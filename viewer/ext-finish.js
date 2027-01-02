// EXT FINISH ON THE 3D PAGE (jb, 3 Dec 2026: "in that 3D program i'd like to
// expand it with a EXT FINISH type area where the user can change the
// finishes either ALL a certain type change or change induvidual peices";
// "make this EXT FINISH area even slicker than the one we have ... super
// simple for the user"; "also ipad friendly").
//
// For someone who has never used the program: open EXT FINISH, tap a part of
// the outside of the house, it lights up and is named in words (FRONT GABLE,
// ROOF · LEFT), then tap a material and a colour. THIS PIECE changes the one
// part, ALL changes every part of the same kind (ALL H. SIDING). UNDO steps
// back, RESET TO ORIGINAL puts the house back as it was drawn.
//
// It changes the faces on screen only (the house as built, viewer/house-mesh.js
// faces): `finish` and `colour` of the faces of the piece. Works the same on a
// locked copy (locked-copy.js), which has no drawing, only the built house.
//
// PIECES are worked out from the faces once a house is open:
//   walls   the finish skins (kind finish) and gable ends: one piece per wall
//           plane, level and finish as drawn. The small faces round a window
//           or at a corner go with the plane they sit against.
//   roof    one piece per roof plane.
//   doors   one piece per door; fascia, soffit and window frames one piece each.
//
// LEVEL CUTS AND SPLIT AT HEIGHT (jb, 4 Dec 2026: "see how the seperation
// lines are vert. can we make them horiz. i'd like the height to be
// changeable .. might need 2 surfaces for an area"; "maybe those lines for
// seperating the window can go horiz instead of vert and those small area
// can be 'colored' seperately"; "go ahead with everything"). A wall plane is
// cut LEVEL at each window's head and sill (and a door's head) into PARTS --
// ABOVE WINDOW, BESIDE WINDOW, BELOW WINDOW -- each tapped and changed on its
// own. STRIPS (jb, same day: "a vertical' paint thing like a switch ...
// so he can create long strips up and down too"; "2 strips of 1 ft each
// brick to make it look like a brick column on the corner"; "allow each
// panel to be moved forward or back behind the other 'paint' surface"):
// the same wall cut upright at its openings' sides, the switch says which
// a tap picks; SPLIT AT DISTANCE adds an upright line from either end; where
// a painted row and a painted strip cross the last painted is in front,
// BRING FORWARD / SEND BACK change it. SPLIT AT HEIGHT adds a level line of the customer's own across the
// wall (a stone wainscot at 3'-0"): - / + by the inch, typed, or dragged on
// the house; REMOVE SPLIT joins the two again; with ALL on, every wall of
// that finish splits at one height. The picked part is outlined round its
// own edge only. The cuts are made here, on the faces shown (the house as
// built is not touched), so a locked copy splits the same way.
//
// FINISH NUMBERS (jb, 6 Dec 2026, finish-list.js): every wall part wears a
// numbered FINISH (FINISH 1, FINISH 2 ...), from the drawing's list -- the
// faces carry `finishNo` -- or, for a house drawn before the list, one
// number for each finish and colour as built. ALL reads CHANGE FINISH 3
// (21): it changes every part on that number. A part changed on its own
// (THIS PIECE) moves onto a new number of its own; the FINISH chips put a
// part onto a number already in use.
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const V = () => window.DraftViewer;
  const WT = () => window.DraftWallTypes;

  const hex = rgb => `#${rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
  const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  // WHAT A CUSTOMER CAN PICK. Wall materials are the drafter's own finishes
  // (wall-types.js); each comes with eight colours.
  const LIGHTS = ['#f4f2ec', '#d4d7da', '#e8dcc2', '#9aa79a', '#5f7487', '#4a5058', '#7a3b2e', '#2b2d30'];
  const MATERIALS = [
    { id: 'siding_h', label: 'SIDING', colours: LIGHTS },
    { id: 'siding_v_bb', label: 'BOARD & BATTEN', colours: LIGHTS },
    { id: 'steel_v', label: 'STEEL', colours: ['#3c4046', '#f4f4f1', '#1f2022', '#4a5058', '#8d9196', '#5b4a3a', '#d8ccb4', '#2f4a3c'] },
    { id: 'shake', label: 'SHAKE', colours: ['#a88864', '#8a6a4a', '#6f5238', '#c2a27a', '#9a9a92', '#5f6a6a', '#4a5058', '#2b2d30'] },
    { id: 'stucco', label: 'STUCCO', colours: ['#f4f2ec', '#e8e2d4', '#e8dcc2', '#d4d7da', '#b8b2a6', '#9aa79a', '#807e7a', '#5a5650'] },
    { id: 'brick', label: 'BRICK', colours: ['#9c4a34', '#7a3b2e', '#b5694a', '#8a5a44', '#c9b79c', '#6b6b6b', '#4a3a34', '#d8cfc4'] },
    { id: 'ledgestone', label: 'STONE', colours: ['#70767c', '#80858a', '#9b9387', '#b8ad9b', '#5e5a52', '#8c7d6a', '#a7a29a', '#4e5256'] },
    // PANEL (jb, 6 Dec 2026): flat boards, PFM METAL or WOOD, joints a GAP
    // ("a small recess and shadow"), a BATTEN, or SOLID (no breaks). One
    // tile; the switches under it pick which of the six it is. A new pick
    // starts PFM with GAP joints.
    { id: 'panel_pfm', label: 'PANEL', colours: ['#3c4046', '#f4f4f1', '#1f2022', '#4a5058', '#8d9196', '#5b4a3a', '#d8ccb4', '#2f4a3c'],
      family: ['panel_pfm', 'panel_pfm_batten', 'panel_pfm_solid', 'panel_wood', 'panel_wood_batten', 'panel_wood_solid'] },
  ];
  // The PANEL look an id is: material and joint.
  const PANEL_IDS = Object.freeze(MATERIALS.find(m => m.id === 'panel_pfm').family);
  const isPanel = id => PANEL_IDS.includes(id);
  const panelParts = id => ({ mat: /_wood/.test(id) ? 'wood' : 'pfm', joint: /_batten$/.test(id) ? 'batten' : /_solid$/.test(id) ? 'solid' : 'gap' });
  const panelId = (mat, joint) => `panel_${mat}${joint === 'gap' ? '' : `_${joint}`}`;
  const WOOD_STAINS = ['#b9875a', '#c99a5e', '#c8a87e', '#9a6a3e', '#8a4a32', '#6e4a30', '#5a5450', '#4a3426'];
  const coloursOfFinish = id => (isPanel(id) && panelParts(id).mat === 'wood' ? WOOD_STAINS
    : (MATERIALS.find(m => m.id === id || (m.family && m.family.includes(id))) || MATERIALS[0]).colours);
  const TRIM = ['#f4f2ec', '#d4d7da', '#e8dcc2', '#4a5058', '#2b2d30', '#5f7487', '#7a3b2e', '#3f5a4a'];
  const COLOURS = {
    roof: ['#4a5058', '#2b2d30', '#5a4a3e', '#6b6b6b', '#7a3b2e', '#3f5a4a', '#8a8f94', '#a07850'],
    fascia: TRIM, soffit: TRIM, frame: TRIM,
    door: ['#4a5058', '#2b2d30', '#7a3b2e', '#3f5a4a', '#5f7487', '#f4f2ec', '#a88864', '#c9a227'],
  };
  // The look of each material tile (CSS), so the tiles read at a glance.
  const TILE = {
    siding_h: 'repeating-linear-gradient(0deg,#cfd3d6 0 7px,#b9bec2 7px 8px)',
    siding_v_bb: 'repeating-linear-gradient(90deg,#d6d9dc 0 12px,#b9bec2 12px 15px)',
    steel_v: 'repeating-linear-gradient(90deg,#4a4f56 0 12px,#1f2124 12px 13px,#6a7078 13px 14px)',
    shake: 'repeating-linear-gradient(90deg,#8a6a4a 0 8px,#6f5238 8px 9px)',
    stucco: 'radial-gradient(#e9e2d4 1px,#d9d0bd 2px) 0 0/5px 5px',
    brick: 'repeating-linear-gradient(0deg,#9c4a34 0 9px,#d8cfc4 9px 11px)',
    ledgestone: 'repeating-linear-gradient(0deg,#80858a 0 4px,#5e5a52 4px 5px,#9b9387 5px 9px,#5e5a52 9px 10px)',
    panel_pfm: 'linear-gradient(90deg,transparent 0 47%,#1a1c1f 47% 50%,transparent 50%),linear-gradient(0deg,transparent 0 48%,#1a1c1f 48% 52%,transparent 52%),#4a4f56',
  };
  const CAT = { finish: 'wall', gable: 'wall', roof: 'roof', fascia: 'fascia', soffit: 'soffit', door: 'door', frame: 'frame' };
  // RAILINGS AND DECKS (jb, 5 Dec 2026: "allow the real estate agent,
  // contractors to change the colors, and type"; on the card, "customer can
  // change both / all of those in 3D rough"). One piece per railing -- its
  // TYPE (balusters or glass; the house is built with both, the other one
  // `off`) and its colour -- and two per deck, DECK FLOOR (walking surface)
  // and DECK SIDES (rim, skirt, stair stringers), each a material and a
  // colour from deck-finishes.js. A look's `finish` is the type or the
  // material's id.
  const DFS = () => window.DraftDeckFinishes;
  const SPECIAL = { railing: 'RAILING', decktop: 'DECK FLOOR', deckside: 'DECK SIDES' };
  const RAIL_TYPES = [{ id: 'balusters', label: 'BALUSTERS' }, { id: 'glass', label: 'GLASS' }];
  // A SOLID WALL has no frame to swap an infill in: that one type, its colour.
  const RAIL_SOLID = [{ id: 'solid', label: 'SOLID WALL' }];
  const specialMats = cat => (cat === 'railing' ? RAIL_TYPES : cat === 'decktop' ? (DFS() ? DFS().TOPS : [])
    : cat === 'deckside' ? (DFS() ? DFS().SIDES : []) : []);
  const specialColours = (cat, id) => {
    const D = DFS();
    if (!D) return TRIM;
    if (cat === 'railing') return D.RAIL_COLOURS.map(c => c[1]);
    return (cat === 'decktop' ? D.topById(id) : D.sideById(id)).colours.map(c => c[1]);
  };
  const specialOk = (cat, id) => specialMats(cat).some(m => m.id === id);
  const specialLabel = (cat, id) => { const m = [...specialMats(cat), ...(cat === 'railing' ? RAIL_SOLID : [])].find(q => q.id === id); return m ? m.label : String(id || '').toUpperCase(); };
  const SPECIAL_TILE = {
    balusters: 'repeating-linear-gradient(90deg,#8a6a4a 0 4px,transparent 4px 12px),#6b7a86',
    glass: 'linear-gradient(135deg,#9cc4e4,#6f9cc4 60%,#b9d6ee)',
    wood: 'repeating-linear-gradient(0deg,#b09674 0 9px,#6f5238 9px 10px)',
    composite: 'repeating-linear-gradient(0deg,#8d8a84 0 9px,#4a4a48 9px 10px)',
    vinyl: '#9a9a96',
    painted: '#d4d7da',
  };
  const ONE_PIECE = { frame: 'WINDOW FRAMES' };
  // FASCIA AND SOFFIT PER BOARD (jb, 7 Dec 2026: "allow it to be a
  // different material that allows the user to change the color, make it
  // PFM default and user should most often use that one"; "99% PFM",
  // "barely ever" anything else, stucco now and then). Each eave board and
  // each rake (either side of a gable's peak) is a piece of its own, and the
  // soffit under it another; Shift (or + ADD on an iPad) picks more, BOTH
  // RAKES takes the gable's other rake, ALL SAME every board in the same
  // material and colour, ALL every one. PFM is the first and big tile; the
  // others sit under MORE. house-mesh tags each face with its board
  // (trimRef: roof, edge, rake side); SAVE TO DRAWING writes roof.edgeTrim.
  const BOARD = Object.freeze({ fascia: 'FASCIA', soffit: 'SOFFIT' });
  const PAINTED_IDS = Object.freeze(['pfm', 'wood', 'fibre_cement']);
  const BOARD_MATS = Object.freeze({ fascia: ['pfm', 'wood', 'fibre_cement', 'stucco', 'stucco_dark'],
    soffit: ['pfm', 'stucco', 'stucco_dark', 'wood', 'fibre_cement'] });
  const BOARD_LABEL = Object.freeze({ pfm: 'PFM', wood: 'WOOD', fibre_cement: 'FIBRE CEMENT', stucco: 'STUCCO', stucco_dark: 'STUCCO DARK' });
  const boardLabel = id => BOARD_LABEL[id] || String(id || 'PFM').toUpperCase().replace(/_/g, ' ');
  const BOARD_TILE = Object.freeze({
    pfm: 'linear-gradient(180deg,#fbfbf9 0 42%,#d5d8da 42% 50%,#f1f2f0 50%)',
    wood: 'repeating-linear-gradient(0deg,#c8a87e 0 6px,#a8875f 6px 7px)',
    fibre_cement: 'repeating-linear-gradient(90deg,#dcd8d0 0 10px,#cdc8be 10px 11px)',
    stucco: TILE.stucco,
    stucco_dark: 'radial-gradient(#8a857c 1px,#6e6a62 2px) 0 0/5px 5px',
  });
  const STUCCO_DARK_COLOURS = ['#6e6a62', '#5a5650', '#807e7a', '#8a857c', '#9a9a92', '#4a5058', '#3c4046', '#2b2d30'];
  const boardColours = id => (PAINTED_IDS.includes(id)
    ? (WT() && WT().fasciaColoursFor ? WT().fasciaColoursFor(id).map(c => c[1]) : TRIM)
    : id === 'stucco_dark' ? STUCCO_DARK_COLOURS : coloursOfFinish(id));


  const IN = 1 / 12;        // an inch, in feet
  const NEAR = 0.02;        // two level lines this close are one
  const SPLIT_DEFAULT_FT = 3;

  // THE HOUSE AS BUILT, kept so every change starts again from it.
  let orig = [];            // the face objects as built (fid = index)
  let kept = [];            // fid -> { pts, seams, finish, colour, tex } as built
  let basePieces = [];      // the pieces as built: { key, cat, name, fids, finish0, plane? }
  let planes = new Map();   // wall plane key -> { key, n, u, floor, lo, hi, auto:[y], windows:[{lo,hi}] }
  // WHAT THE CUSTOMER HAS DONE: splits and looks, nothing else.
  let splits = [];          // { id, grp, plane, h } h ft above the plane's floor, or { dir: 'v', end: 'L'|'R', d } from an end
  let looks = new Map();    // part key -> { finish?, colour?, z } (z: in front of lower)
  let modes = new Map();    // wall plane key -> 'upright' when taps pick its strips
  let nextSplit = 1;
  // WHAT IS ON SCREEN NOW, made from the two.
  let pieces = [];          // { id, key, cat, name, fids, finish0, plane?, lo?, hi?, loId?, hiId? }
  let pieceOf = new Map();  // fid -> piece
  let srcOf = [];           // fid -> the as-built face it was cut from
  let cutsOf = new Map();   // fid -> [{ i, y }] the edges a level cut made
  let undo = [];
  let picked = null;
  let all = false;
  // DECK n RAILINGS (jb, 6 Dec 2026): every railing on the picked one's deck.
  let byDeck = false;
  // BOARDS (fascia, soffit): more picked with Shift / + ADD, and how far a
  // change reaches: 'one' (the picked ones), 'rakes', 'same'.
  let extra = [];
  let boardMode = 'one';
  let addMode = false;
  let moreMats = false;
  let outlineCache = null;

  // ── GEOMETRY ────────────────────────────────────────────────────────────
  function normalOf(pts) {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      nx += (p.y - q.y) * (p.z + q.z); ny += (p.z - q.z) * (p.x + q.x); nz += (p.x - q.x) * (p.y + q.y);
    }
    const area = Math.hypot(nx, ny, nz) / 2;
    const l = area * 2 || 1;
    return { x: nx / l, y: ny / l, z: nz / l, area };
  }
  const centroid = pts => {
    const c = { x: 0, y: 0, z: 0 };
    pts.forEach(p => { c.x += p.x; c.y += p.y; c.z += p.z; });
    return { x: c.x / pts.length, y: c.y / pts.length, z: c.z / pts.length };
  };
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  // A gable end can carry its finish as `wears` only.
  const finishId = f => (typeof f.finish === 'string' ? f.finish : typeof f.wears === 'string' ? f.wears : null);

  // Which side of the house a direction faces, from the front (frontYaw:
  // the camera's yaw standing in front; yaw 0 sits at +z).
  function sideOf(n) {
    if (Math.hypot(n.x, n.z) < 0.2) return null;
    const yaw = (Math.atan2(n.x, n.z) * 180 / Math.PI + 360) % 360;
    const rel = (yaw - V().frontYaw() + 360 + 45) % 360;
    return ['FRONT', 'RIGHT', 'BACK', 'LEFT'][Math.floor(rel / 90)];
  }

  // A face cut at v along an axis -- 'y' (level, at a height) or 't'
  // (upright, at a distance along the wall: R is the wall's right) -- the
  // part below / left (keepBelow) or above / right. Each corner carries what
  // its edge (to the next corner) is: `seam` (not inked, as house-mesh
  // blendSeams left it) and `cut` ({ axis, v }, for an edge the cut made).
  function clipBy(pts, info, axis, v, keepBelow, R) {
    const at = p => (axis === 'y' ? p.y : p.x * R.x + p.z * R.z);
    const inside = p => (keepBelow ? at(p) <= v + 1e-6 : at(p) >= v - 1e-6);
    let out = [], oi = [];
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
      if (ia) { out.push(a); oi.push(info[i]); }
      if (ia !== ib) {
        const t = (v - at(a)) / (at(b) - at(a));
        const x = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
        out.push(x);
        oi.push(ia ? { seam: false, cut: { axis, v } } : info[i]);
      }
    }
    // A corner twice over: the later says what its edge is.
    const same = (p, q) => Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6 && Math.abs(p.z - q.z) < 1e-6;
    const P = [], I = [];
    out.forEach((p, i) => {
      if (P.length && same(P[P.length - 1], p)) { P[P.length - 1] = p; I[I.length - 1] = oi[i]; return; }
      P.push(p); I.push(oi[i]);
    });
    if (P.length > 1 && same(P[P.length - 1], P[0])) { P.pop(); I.pop(); }
    out = P; oi = I;
    return { pts: out, info: oi };
  }

  // ── PIECES AS BUILT ─────────────────────────────────────────────────────
  function build() {
    const v = V(), st = v.state;
    orig = []; kept = []; basePieces = []; planes = new Map();
    splits = []; looks = new Map(); modes = new Map(); undo = []; picked = null; all = false; nextSplit = 1;
    extra = []; boardMode = 'one'; addMode = false; moreMats = false;
    pieces = []; pieceOf = new Map(); srcOf = []; cutsOf = new Map(); outlineCache = null;
    const base = st.whole && st.whole.faces;
    if (!base) { $('extfin-open').disabled = true; return; }
    orig = base.slice();
    const b = st.whole.bounds || st.bounds;
    const mid = b ? { x: (b.lo.x + b.hi.x) / 2, y: (b.lo.y + b.hi.y) / 2, z: (b.lo.z + b.hi.z) / 2 } : { x: 0, y: 0, z: 0 };
    const levelName = new Map((st.groups || []).map(g => [g.id, g.name]));
    const floorOf = new Map((st.groups || []).filter(g => Number.isFinite(g.floor)).map(g => [g.id, g.floor]));
    const byKey = new Map();
    const at = new Map();     // fid -> piece as built
    const add = (key, make, f) => {
      if (!byKey.has(key)) { const p = { key, fids: [], ...make() }; byKey.set(key, p); basePieces.push(p); }
      const p = byKey.get(key);
      p.fids.push(f.fid);
      at.set(f.fid, p);
    };
    // The planes walls and roofs are made of, from their big faces; the
    // small faces (window reveals, ends, edges) join the nearest of them.
    const planar = [];
    base.forEach((f, i) => {
      f.fid = i;
      kept[i] = { pts: f.pts, seams: f.seams, finish: f.finish, colour: f.colour ? f.colour.slice() : f.colour, tex: f.tex, off: !!f.off };
      // A railing's faces (both infills) and a deck's two surfaces.
      if (f.railingId != null && (f.kind === 'railing' || f.railGlass)) {
        add(`railing|${f.railingId}`, () => ({ cat: 'railing', name: f.railDeckNo ? `DECK ${f.railDeckNo} · RAILING` : 'RAILING',
          finish0: f.railInfillNow === 'glass' || f.railInfillNow === 'solid' ? f.railInfillNow : 'balusters',
          ...(f.railDeckId != null ? { deckId: String(f.railDeckId), deckNo: f.railDeckNo } : {}) }), f);
        return;
      }
      if (f.deckId != null && (f.deckPart === 'top' || f.deckPart === 'side')) {
        const dc = f.deckPart === 'top' ? 'decktop' : 'deckside';
        add(`${dc}|${f.deckId}`, () => ({ cat: dc, name: f.deckNo ? `DECK ${f.deckNo} · ${dc === 'decktop' ? 'FLOOR' : 'SIDES'}` : SPECIAL[dc],
          finish0: f.deckMat || 'wood', ...(f.deckNo ? { deckId: String(f.deckId), deckNo: f.deckNo } : {}) }), f);
        return;
      }
      // A FASCIA BOARD or the SOFFIT under it: one piece per board.
      if ((f.kind === 'fascia' || f.kind === 'soffit') && f.trimRef && f.pts && f.pts.length >= 3) {
        const r = f.trimRef;
        const where = r.kind === 'canopy' ? 'canopy' : r.kind === 'gableSoffit' ? `g${r.edge}` : `${r.edge}${r.side || ''}`;
        add(`${f.kind}|${r.roofId}|${where}`, () => ({ cat: f.kind, name: BOARD[f.kind],
          finish0: (f.kind === 'fascia' ? r.fascia : r.soffit) || 'pfm',
          board: { roofId: r.roofId, edge: r.edge, side: r.side || null, kind: r.kind, out: r.out || null, dir: r.dir || null } }), f);
        return;
      }
      const cat = CAT[f.kind];
      if (!cat || !f.pts || f.pts.length < 3) return;
      if (f.kind === 'door' && !f.swing) return;
      if (BOARD[cat]) { add(cat, () => ({ cat, name: BOARD[cat], finish0: 'pfm' }), f); return; }
      if (ONE_PIECE[cat]) { add(cat, () => ({ cat, name: ONE_PIECE[cat] }), f); return; }
      if (cat === 'door') {
        const d = f.swing.door || f.swing;
        const key = `door|${[d.ax, d.az, d.bx, d.bz].map(x => Math.round((x || 0) * 10)).join(',')}`;
        const n = { x: f.swing.nx || 0, y: 0, z: f.swing.nz || 0 };
        add(key, () => ({ cat, name: `${sideOf(n) || ''} DOOR`.trim() }), f);
        return;
      }
      const n = normalOf(f.pts), c = centroid(f.pts);
      // Outward: away from the middle of the house (roofs: upward).
      if (cat === 'roof' ? n.y < 0 : (n.x * (c.x - mid.x) + n.z * (c.z - mid.z)) < 0) { n.x = -n.x; n.y = -n.y; n.z = -n.z; }
      planar.push({ f, cat, n, c, d: n.x * c.x + n.y * c.y + n.z * c.z });
    });
    const found = [];
    const noOf = f => (Number.isInteger(f.finishNo) && f.finishNo > 0 ? f.finishNo : null);
    const keyOf = (q, n, d) => [q.cat, q.cat === 'wall' ? q.f.group || '' : '', q.cat === 'wall' ? (finishId(q.f) || q.f.kind) + (noOf(q.f) ? `#${noOf(q.f)}` : '') : '',
      q.cat === 'wall' && q.f.kind === 'gable' ? 'g' : '', Math.round(n.x * 20), Math.round(n.y * 20), Math.round(n.z * 20),
      Math.round(d * 4)].join('|');
    const sameFamily = (q, pl) => pl.cat === q.cat && (q.cat !== 'wall'
      || (pl.group === (q.f.group || '') && pl.finish === (finishId(q.f) || q.f.kind) && pl.gable === (q.f.kind === 'gable')
        && pl.no === noOf(q.f)));
    planar.filter(q => q.n.area >= 1 && (q.cat === 'roof' || Math.abs(q.n.y) < 0.3)).forEach(q => {
      const key = keyOf(q, q.n, q.d);
      if (!found.some(pl => pl.key === key)) {
        found.push({ key, cat: q.cat, n: q.n, d: q.d, group: q.f.group || '', finish: finishId(q.f) || q.f.kind, gable: q.f.kind === 'gable', no: noOf(q.f) });
      }
    });
    const nameOf = pl => {
      const side = sideOf(pl.n);
      if (pl.cat === 'roof') return side ? `ROOF · ${side}` : 'ROOF · FLAT';
      if (pl.gable) return `${side || ''} GABLE`.trim();
      const level = levelName.get(pl.group);
      return `${side || ''} WALL${level ? ` · ${level}` : ''}`.trim();
    };
    const asPlane = pl => ({ cat: pl.cat, name: nameOf(pl), finish0: pl.finish, n: pl.n, group: pl.group, ...(pl.no ? { no0: pl.no } : {}) });
    planar.forEach(q => {
      let best = null, gap = Infinity;
      found.forEach(pl => {
        if (!sameFamily(q, pl)) return;
        const g = Math.abs(pl.n.x * q.c.x + pl.n.y * q.c.y + pl.n.z * q.c.z - pl.d);
        const turn = 1 - (pl.n.x * q.n.x + pl.n.y * q.n.y + pl.n.z * q.n.z);
        const score = g + turn * 0.05;
        if (score < gap) { gap = score; best = pl; }
      });
      if (best && gap < 0.75) add(best.key, () => asPlane(best), q.f);
      else if (q.n.area >= 0.05 && (q.cat === 'roof' || Math.abs(q.n.y) < 0.5)) {
        const key = keyOf(q, q.n, q.d);
        add(key, () => asPlane({ cat: q.cat, n: q.n, gable: q.f.kind === 'gable', group: q.f.group || '', finish: finishId(q.f) || q.f.kind, no: noOf(q.f) }), q.f);
      }
    });
    // A BOARD'S NAME: the side of the house it faces and what it is --
    // FRONT EAVE, FRONT GABLE · LEFT RAKE, SOFFIT · BACK EAVE, PORCH CEILING
    // (left and right as seen standing outside, facing it).
    basePieces.filter(p => p.board).forEach(p => {
      const b = p.board;
      const side = b.out ? sideOf({ x: b.out.x, y: 0, z: b.out.z }) : null;
      let what;
      if (b.kind === 'canopy') what = 'PORCH CEILING';
      else if (b.kind === 'gableSoffit') what = `${side || ''} GABLE WALL`.trim();
      else if (b.kind === 'gable') {
        let lr = '';
        if (b.side && b.out && b.dir) {
          const right = b.dir.x * b.out.z - b.dir.z * b.out.x > 0;
          lr = (b.side === 'a') === right ? 'LEFT ' : 'RIGHT ';
        }
        what = `${side || ''} GABLE · ${lr}RAKE`.trim();
      } else what = `${side || ''} EAVE`.trim();
      p.name = p.cat === 'soffit' && b.kind !== 'canopy' ? `SOFFIT · ${what}` : what;
    });
    // Two parts with one name: the wall's finish as drawn says which, then
    // a number.
    const tally = () => { const m = new Map(); basePieces.forEach(p => m.set(p.name, (m.get(p.name) || 0) + 1)); return m; };
    let seen = tally();
    basePieces.forEach(p => {
      if (seen.get(p.name) > 1 && p.cat === 'wall' && p.finish0 && p.finish0 !== 'gable') p.name = `${p.name} · ${finishLabel(p.finish0)}`;
    });
    seen = tally();
    const count = new Map();
    basePieces.forEach(p => {
      if (seen.get(p.name) < 2) return;
      count.set(p.name, (count.get(p.name) || 0) + 1);
      p.name = `${p.name} ${count.get(p.name)}`;
    });
    // A NUMBER FOR EVERY WALL PIECE: its own (the drawing's list), else the
    // number already worn by the same finish and colour, else a new one --
    // the most used look first, as the drafter's list numbers an old house.
    {
      const lookOf = p => `${p.finish0}|${kept[p.fids[0]] && kept[p.fids[0]].colour ? hex(kept[p.fids[0]].colour) : ''}`;
      const isLib = id => !!(WT() && WT().finishById && WT().finishById(id).id === id) || !!materialOf(id);
      const walls = basePieces.filter(p => p.cat === 'wall' && isLib(p.finish0));
      const byLook = new Map();
      walls.forEach(p => { if (p.no0 && !byLook.has(lookOf(p))) byLook.set(lookOf(p), p.no0); });
      let next = Math.max(0, ...walls.map(p => p.no0 || 0)) + 1;
      const loose = walls.filter(p => !p.no0);
      const tally = new Map();
      loose.forEach(p => tally.set(lookOf(p), (tally.get(lookOf(p)) || 0) + 1));
      [...tally.keys()].sort((a, b) => tally.get(b) - tally.get(a)).forEach(k => { if (!byLook.has(k)) byLook.set(k, next++); });
      loose.forEach(p => { p.no0 = byLook.get(lookOf(p)); });
    }
    // EACH WALL PLANE: where it runs (t, feet along it to the right as seen
    // from outside), its floor, and its openings (from the reveals: an
    // upright face across the wall that starts or stops inside its height),
    // whose heads and sills give the level lines and whose sides the upright.
    basePieces.filter(p => p.cat === 'wall').forEach(p => {
      const N = { x: p.n.x, y: 0, z: p.n.z };
      const nl = Math.hypot(N.x, N.z) || 1;
      N.x /= nl; N.z /= nl;
      const R = { x: N.z, y: 0, z: -N.x };
      const T = q => q.x * R.x + q.z * R.z;
      let lo = Infinity, hi = -Infinity, tlo = Infinity, thi = -Infinity, dsum = 0, dn = 0;
      const jambs = [];
      p.fids.forEach(fid => {
        const f = base[fid], m = normalOf(f.pts);
        const ys = f.pts.map(q => q.y);
        if (Math.abs(dot(m, N)) > 0.9) {
          lo = Math.min(lo, ...ys); hi = Math.max(hi, ...ys);
          f.pts.forEach(q => { const t = T(q); tlo = Math.min(tlo, t); thi = Math.max(thi, t); dsum += dot(q, N); dn += 1; });
          return;
        }
        if (Math.abs(m.y) < 0.3 && Math.abs(dot(m, N)) < 0.3) {
          jambs.push({ lo: Math.min(...ys), hi: Math.max(...ys), t: f.pts.reduce((s, q) => s + T(q), 0) / f.pts.length });
        }
      });
      if (!(hi - lo > 0.1) || !(thi - tlo > 0.1)) return;
      const auto = [];
      const addAuto = y => { if (y > lo + NEAR && y < hi - NEAR && !auto.some(a => Math.abs(a - y) < NEAR)) auto.push(y); };
      const groups = [];
      jambs.forEach(j => {
        const inside = j.lo > lo + NEAR || j.hi < hi - NEAR;
        if (!inside || !(j.hi - j.lo > 0.3)) return;
        addAuto(j.lo); addAuto(j.hi);
        let g = groups.find(w => Math.abs(w.lo - j.lo) < NEAR && Math.abs(w.hi - j.hi) < NEAR);
        if (!g) { g = { lo: j.lo, hi: j.hi, ts: [] }; groups.push(g); }
        if (!g.ts.some(t => Math.abs(t - j.t) < 0.05)) g.ts.push(j.t);
      });
      // Openings of one height side by side: their sides two by two.
      const windows = [];
      groups.forEach(g => {
        const ts = g.ts.sort((a, b) => a - b);
        if (ts.length < 2) { windows.push({ lo: g.lo, hi: g.hi, t0: ts[0] - 0.01, t1: ts[0] + 0.01 }); return; }
        for (let k = 0; k + 1 < ts.length; k += 2) windows.push({ lo: g.lo, hi: g.hi, t0: ts[k], t1: ts[k + 1] });
      });
      auto.sort((a, b) => a - b);
      const floor = floorOf.has(p.group) ? floorOf.get(p.group) : null;
      const plane = { key: p.key, n: N, r: R, floor, lo, hi, tlo, thi, depth: dn ? dsum / dn : 0, auto, windows, name: p.name };
      planes.set(p.key, plane);
      p.plane = plane;
    });
    $('extfin-open').disabled = !basePieces.length;
    rebuild(null);
    // A customer's own saved picks (a copy they saved or sent back): on
    // again, over the house as drawn, so RESET still goes back to that.
    const mine = st.lockedFile && st.lockedFile.customer;
    if (mine && (Array.isArray(mine.edits) || Array.isArray(mine.splits))) restoreChoices(mine, { quiet: true });
    document.body.dataset.extfinChanges = String(edits().length);
    document.body.dataset.extfinSplits = String(splits.length);
  }

  // ── THE PARTS ON SCREEN: the house as built, cut and dressed ────────────
  //
  // A wall plane is cut both ways, into a grid: LEVEL at its level lines
  // (openings' heads and sills, the customer's heights) and UPRIGHT at its
  // upright lines (openings' sides, the customer's distances). It has two
  // sets of parts over the one grid: LEVEL parts (rows: ABOVE / BESIDE /
  // BELOW WINDOW) and UPRIGHT parts (STRIP: columns, the window's column in
  // two, above and below it). Each part can be painted; where a painted row
  // and a painted strip cross, the one in front shows (jb, 4 Dec 2026:
  // "allow each panel to be moved forward or back behind the other 'paint'
  // surface"): the last painted is in front, BRING FORWARD / SEND BACK
  // change it.
  const ref = pl => (Number.isFinite(pl.floor) ? pl.floor : pl.lo);
  // Where a customer's line is: a height (level) or a distance along the
  // wall from its left or right end (upright), as seen from outside.
  const splitAt = s => {
    const pl = planes.get(s.plane);
    if (!pl) return NaN;
    if (s.dir === 'v') return s.end === 'R' ? pl.thi - s.d : pl.tlo + s.d;
    return ref(pl) + s.h;
  };
  const valOf = s => (s.dir === 'v' ? s.d : s.h);
  // Lines along an axis, low to high, ends first and last; two on one spot
  // are one (the customer's own wins: it can be moved off).
  function tidy(out) {
    out.sort((a, b) => a.v - b.v);
    const keep = [];
    out.forEach(l => {
      const last = keep[keep.length - 1];
      if (last && Math.abs(l.v - last.v) < NEAR) {
        if (l.end) keep[keep.length - 1] = l;
        else if (l.id[0] === 's' && !last.end) keep[keep.length - 1] = l;
        return;
      }
      keep.push(l);
    });
    return keep;
  }
  function linesOf(pl) {
    const out = [{ v: pl.lo, id: 'b' }, { v: pl.hi, id: 't', end: true }];
    pl.auto.forEach(y => out.push({ v: y, id: `w${Math.round(y * 96)}` }));
    splits.filter(s => s.plane === pl.key && s.dir !== 'v').forEach(s => {
      const y = splitAt(s);
      if (y > pl.lo + NEAR && y < pl.hi - NEAR) out.push({ v: y, id: `s${s.id}` });
    });
    const keep = tidy(out);
    keep[0].end = true;
    return keep;
  }
  function colsOf(pl) {
    const out = [{ v: pl.tlo, id: 'L' }, { v: pl.thi, id: 'R', end: true }];
    pl.windows.forEach(w => [w.t0, w.t1].forEach(t => {
      if (t > pl.tlo + NEAR && t < pl.thi - NEAR) out.push({ v: t, id: `j${Math.round(t * 96)}` });
    }));
    splits.filter(s => s.plane === pl.key && s.dir === 'v').forEach(s => {
      const t = splitAt(s);
      if (t > pl.tlo + NEAR && t < pl.thi - NEAR) out.push({ v: t, id: `s${s.id}` });
    });
    const keep = tidy(out);
    keep[0].end = true;
    return keep;
  }
  const indexIn = (lines, v) => {
    for (let k = 0; k + 2 < lines.length; k += 1) if (v < lines[k + 1].v) return k;
    return Math.max(0, lines.length - 2);
  };

  // A door stands on the floor.
  const isDoor = (pl, w) => w.lo < ref(pl) + 0.5;
  // A row's name from the openings beside it.
  function rowLabel(pl, lo, hi) {
    const mid = (lo + hi) / 2;
    if (!pl.windows.length) return null;
    const word = pl.windows.every(w => isDoor(pl, w)) ? 'DOOR' : 'WINDOW';
    const by = pl.windows.filter(w => mid > w.lo && mid < w.hi);
    if (by.length) return `BESIDE ${by.every(w => isDoor(pl, w)) ? 'DOOR' : 'WINDOW'}`;
    if (pl.windows.every(w => mid >= w.hi)) return `ABOVE ${word}`;
    if (pl.windows.every(w => mid <= w.lo)) return `BELOW ${word}`;
    return 'BETWEEN WINDOWS';
  }
  // The openings in a strip (by its middle), and the heights that cut it.
  const openingsIn = (pl, t0, t1) => pl.windows.filter(w => (t0 + t1) / 2 > w.t0 && (t0 + t1) / 2 < w.t1);
  function subEdges(pl, t0, t1) {
    const ys = [];
    openingsIn(pl, t0, t1).forEach(w => [w.lo, w.hi].forEach(y => { if (!ys.some(o => Math.abs(o - y) < NEAR)) ys.push(y); }));
    return ys.sort((a, b) => a - b);
  }
  const subAt = (edges, y) => edges.filter(e => y > e + 1e-6).length;
  // A strip's name from the openings beside it, or in it (above, below).
  function colLabel(pl, t0, t1, sub, edges) {
    if (!pl.windows.length) return null;
    const mid = (t0 + t1) / 2;
    const word = ws => (ws.length && ws.every(w => isDoor(pl, w)) ? 'DOOR' : 'WINDOW');
    const inn = openingsIn(pl, t0, t1);
    if (inn.length) {
      if (sub === 0) return `BELOW ${word(inn)}`;
      if (sub === edges.length) return `ABOVE ${word(inn)}`;
      return sub % 2 ? word(inn) : 'BETWEEN WINDOWS';
    }
    if (pl.windows.every(w => mid <= w.t0)) return `LEFT OF ${word(pl.windows)}`;
    if (pl.windows.every(w => mid >= w.t1)) return `RIGHT OF ${word(pl.windows)}`;
    return 'BETWEEN WINDOWS';
  }
  // Several of one name: LOWER / UPPER (LEFT / RIGHT), or numbered.
  function numbered(labels, two, three) {
    const group = new Map();
    labels.forEach((l, i) => { const g = l || ''; if (!group.has(g)) group.set(g, []); group.get(g).push(i); });
    const names = labels.slice();
    group.forEach((idx, l) => {
      if (idx.length === 1) return;
      idx.forEach((i, k) => {
        const tag = idx.length === 2 ? two[k] : idx.length === 3 ? three[k] : `${k + 1}`;
        names[i] = l ? `${l} · ${tag}` : tag;
      });
    });
    return names;
  }

  let uprightOf = new Map(); // fid -> the UPRIGHT part its cell is in
  let cellOf = new Map();    // fid -> { pl, r, c }

  // prev: the parts as they were (to carry each look on to the parts made
  // from it); null when the house is new.
  function rebuild(prev) {
    const v = V(), st = v.state;
    if (!orig.length) return;
    const faces = orig.slice();
    srcOf = orig.map((f, i) => i);
    cutsOf = new Map();
    cellOf = new Map();
    const newPieces = [];
    basePieces.forEach(bp => {
      const pl = bp.plane;
      if (!pl) {
        const p = { key: bp.key, cat: bp.cat, name: bp.name, finish0: bp.finish0, fids: bp.fids.slice(), ...(bp.no0 ? { no0: bp.no0 } : {}),
          ...(bp.deckId != null ? { deckId: bp.deckId, deckNo: bp.deckNo } : {}), ...(bp.board ? { board: bp.board } : {}) };
        bp.fids.forEach(fid => {
          const f = orig[fid], k = kept[fid];
          f.pts = k.pts; if (k.seams) f.seams = k.seams.slice(); else delete f.seams;
        });
        newPieces.push(p);
        return;
      }
      const rows = linesOf(pl), cols = colsOf(pl);
      pl.rows = rows; pl.cols = cols;
      const T = q => q.x * pl.r.x + q.z * pl.r.z;
      const rowCut = rows.slice(1, -1).map(l => l.v), colCut = cols.slice(1, -1).map(l => l.v);
      const cutAll = (list, axis, vals) => {
        const out = [];
        list.forEach(fr => {
          let pts = fr.pts, info = fr.info, n = 0;
          const cs = pts.map(q => (axis === 'y' ? q.y : T(q)));
          const a0 = Math.min(...cs), a1 = Math.max(...cs);
          vals.forEach(val => {
            if (!(val > a0 + 1e-4 && val < a1 - 1e-4) || pts.length < 3) return;
            const below = clipBy(pts, info, axis, val, true, pl.r), above = clipBy(pts, info, axis, val, false, pl.r);
            if (below.pts.length >= 3 && normalOf(below.pts).area > 1e-6) { out.push(below); n += 1; }
            pts = above.pts; info = above.info;
          });
          if (pts.length >= 3 && (!n || normalOf(pts).area > 1e-6)) out.push({ pts, info });
          else if (!n) out.push(fr);
        });
        return out;
      };
      const cells = [];
      bp.fids.forEach(fid => {
        const f = orig[fid], k = kept[fid];
        const info0 = k.pts.map((q, i) => ({ seam: !!(k.seams && k.seams[i]), cut: null }));
        const frags = cutAll(cutAll([{ pts: k.pts, info: info0 }], 'y', rowCut), 't', colCut);
        frags.forEach((fr, n) => {
          // A face left whole is the face as built; a cut one is new pieces,
          // the face as built kept as it was (the house built is not cut).
          let face;
          if (n === 0) { face = frags.length > 1 ? { ...f } : f; faces[fid] = face; } else { face = { ...f }; faces.push(face); srcOf.push(fid); }
          face.fid = n === 0 ? fid : faces.length - 1;
          face.pts = fr.pts;
          const seams = fr.info.map(x => !!x.seam);
          if (seams.some(Boolean)) face.seams = seams; else delete face.seams;
          const cuts = [];
          fr.info.forEach((x, i) => { if (x.cut) cuts.push({ i, axis: x.cut.axis, v: x.cut.v }); });
          if (cuts.length) cutsOf.set(face.fid, cuts);
          // Which cell: by its middle; a face across the wall (a head, a
          // sill, a jamb) goes with the wall it is the edge of.
          const m = normalOf(fr.pts), c = centroid(fr.pts);
          const r = indexIn(rows, c.y - m.y * 0.01), col = indexIn(cols, T(c) - (m.x * pl.r.x + m.z * pl.r.z) * 0.01);
          cellOf.set(face.fid, { pl, r, c: col });
          cells.push({ fid: face.fid, r, c: col });
        });
      });
      // LEVEL parts: the rows.
      const liveRows = [...new Set(cells.map(x => x.r))].sort((a, b) => a - b);
      const rowNames = numbered(liveRows.map(r => rowLabel(pl, rows[r].v, rows[r + 1].v)), ['LOWER', 'UPPER'], ['LOWER', 'MIDDLE', 'UPPER']);
      pl.rowPart = new Map();
      liveRows.forEach((r, i) => {
        const key = `${pl.key}#${rows[r].id}~${rows[r + 1].id}`;
        const p = { key, cat: 'wall', layer: 'level', name: liveRows.length > 1 && rowNames[i] ? `${bp.name} · ${rowNames[i]}` : bp.name,
          finish0: bp.finish0, ...(bp.no0 ? { no0: bp.no0 } : {}), fids: cells.filter(x => x.r === r).map(x => x.fid), plane: pl,
          lo: rows[r].v, hi: rows[r + 1].v, loId: rows[r].id, hiId: rows[r + 1].id,
          region: { y0: rows[r].v, y1: rows[r + 1].v, t0: pl.tlo, t1: pl.thi } };
        pl.rowPart.set(r, p);
        newPieces.push(p);
      });
      // UPRIGHT parts: the strips, the one with an opening in it in two.
      pl.edgesOf = new Map();
      const subOfCell = (r, c) => {
        if (!pl.edgesOf.has(c)) pl.edgesOf.set(c, subEdges(pl, cols[c].v, cols[c + 1].v));
        return subAt(pl.edgesOf.get(c), (rows[r].v + rows[r + 1].v) / 2);
      };
      const strips = new Map();
      cells.forEach(x => {
        const sub = subOfCell(x.r, x.c);
        const k = `${x.c}|${sub}`;
        if (!strips.has(k)) strips.set(k, { c: x.c, sub, fids: [] });
        strips.get(k).fids.push(x.fid);
      });
      const list = [...strips.values()].sort((a, b) => a.c - b.c || a.sub - b.sub);
      const labels = list.map(s => colLabel(pl, cols[s.c].v, cols[s.c + 1].v, s.sub, pl.edgesOf.get(s.c)));
      const names = numbered(labels, ['LEFT', 'RIGHT'], ['1', '2', '3']);
      pl.stripPart = new Map();
      list.forEach((s, i) => {
        const edges = pl.edgesOf.get(s.c);
        const key = `${pl.key}|${cols[s.c].id}~${cols[s.c + 1].id}|${s.sub}`;
        const p = { key, cat: 'wall', layer: 'upright', name: `${bp.name} · STRIP${names[i] ? ` · ${names[i]}` : list.length > 1 ? ` ${i + 1}` : ''}`,
          finish0: bp.finish0, ...(bp.no0 ? { no0: bp.no0 } : {}), fids: s.fids, plane: pl, sub: s.sub, cLoId: cols[s.c].id, cHiId: cols[s.c + 1].id,
          region: { t0: cols[s.c].v, t1: cols[s.c + 1].v, y0: s.sub ? edges[s.sub - 1] : pl.lo, y1: s.sub < edges.length ? edges[s.sub] : pl.hi } };
        p.lo = p.region.y0; p.hi = p.region.y1;
        pl.stripPart.set(`${s.c}|${s.sub}`, p);
        newPieces.push(p);
      });
      pl.subOfCell = subOfCell;
    });
    // Each part keeps its look, or takes the look of the part it came from.
    if (prev) {
      const next = new Map();
      newPieces.forEach(p => {
        if (looks.has(p.key)) { next.set(p.key, looks.get(p.key)); return; }
        if (!p.plane) return;
        const cy = (p.region.y0 + p.region.y1) / 2, ct = (p.region.t0 + p.region.t1) / 2;
        const from = prev.find(o => o.plane === p.plane && o.layer === p.layer
          && cy >= o.region.y0 && cy < o.region.y1 && ct >= o.region.t0 && ct < o.region.t1);
        if (from && looks.has(from.key)) next.set(p.key, { ...looks.get(from.key) });
      });
      looks = next;
    }
    // Names stay one of a kind.
    const seen = new Map();
    newPieces.forEach(p => {
      const n = (seen.get(p.name) || 0) + 1;
      seen.set(p.name, n);
      if (n > 1) p.name = `${p.name} (${n})`;
    });
    pieces = newPieces.map((p, id) => ({ ...p, id }));
    pieceOf = new Map();
    uprightOf = new Map();
    pieces.forEach(p => p.fids.forEach(fid => (p.layer === 'upright' ? uprightOf : pieceOf).set(fid, p)));
    planes.forEach(pl => {
      if (!pl.rowPart) return;
      pl.rowPart.forEach((p, r) => pl.rowPart.set(r, pieces.find(q => q.key === p.key)));
      pl.stripPart.forEach((p, k) => pl.stripPart.set(k, pieces.find(q => q.key === p.key)));
    });
    st.whole.faces = faces;
    outlineCache = null;
    dress();
  }

  // A part's paint, when it has some.
  const paintOf = p => { const l = p && looks.get(p.key); return l && (l.finish || l.colour || l.panel) ? l : null; };
  // What shows on a cell of a wall: the painted part in front, of its row
  // and its strip; null when neither is painted.
  function cellLook(pl, r, c) {
    const a = paintOf(pl.rowPart.get(r)), b = paintOf(pl.stripPart.get(`${c}|${pl.subOfCell(r, c)}`));
    if (a && b) return (b.z || 0) >= (a.z || 0) ? b : a;
    return a || b;
  }

  // The looks on the faces: as built, then each part's own.
  function dress() {
    const faces = V().state.whole.faces;
    faces.forEach((f, fid) => {
      const k = kept[srcOf[fid]];
      if (!k || !(pieceOf.has(fid) || uprightOf.has(fid))) return;
      f.finish = k.finish; f.colour = k.colour ? k.colour.slice() : k.colour; f.tex = k.tex;
      if (f.finish === undefined) delete f.finish;
      if (f.tex === undefined) delete f.tex;
      if (k.off) f.off = true; else delete f.off;
      delete f.panelSet;
    });
    // A railing takes its type (the other infill goes off) and its colour on
    // its posts and rails; a deck surface its colour, and the floor its
    // boards where the material is laid in boards.
    const wearSpecial = (p, look) => p.fids.forEach(fid => {
      const f = faces[fid];
      if (p.cat === 'railing') {
        if (look.finish && f.railInfill) { if (f.railInfill === look.finish) delete f.off; else f.off = true; }
        if (look.colour && f.kind === 'railing') f.colour = rgbOf(look.colour);
        return;
      }
      if (look.colour) f.colour = rgbOf(look.colour);
      if (p.cat === 'decktop' && look.finish && f.boardsTex && DFS()) {
        if (DFS().topById(look.finish).boards) { f.finish = DFS().BOARDS_FINISH; f.tex = f.boardsTex; }
        else { delete f.finish; delete f.tex; }
      }
    });
    const wear = (f, look, wall) => {
      if (look.finish && wall && look.finish !== finishId(f)) { f.finish = look.finish; f.tex = texFor(f); }
      if (look.colour) f.colour = rgbOf(look.colour);
      // The part's own panel rows / shift / gap shade, over the drafter's.
      if (look.panel && wall && f.panelFrame) f.panelSet = { ...(f.panelFrame.set || {}), ...look.panel };
    };
    // A board: PFM / wood / fibre cement a plain painted board (the
    // soffit's PFM vented), a stucco its finish and texture.
    const wearBoard = (p, look) => p.fids.forEach(fid => {
      const f = faces[fid], fin = look.finish;
      if (fin && fin !== p.finish0) {
        const HM = window.DraftHouseMesh;
        if (p.cat === 'soffit' && fin === 'pfm' && HM && HM.VENTED_SOFFIT) { f.finish = HM.VENTED_SOFFIT; f.tex = f.stex || f.tex; }
        else if (PAINTED_IDS.includes(fin)) { delete f.finish; delete f.tex; }
        else { f.finish = fin; f.tex = p.cat === 'soffit' ? (f.stex || f.tex) : texFor(f); if (!f.tex) delete f.tex; }
      }
      if (look.colour) f.colour = rgbOf(look.colour);
    });
    pieces.forEach(p => {
      if (p.plane) return;
      const look = paintOf(p);
      if (look && SPECIAL[p.cat]) wearSpecial(p, look);
      else if (look && BOARD[p.cat]) wearBoard(p, look);
      else if (look) p.fids.forEach(fid => wear(faces[fid], look, p.cat === 'wall'));
    });
    // A PFM SOFFIT FOLLOWS ITS BOARD (as built: in the fascia's colour
    // unless it has its own): a board recoloured takes the soffit under it
    // along, until the soffit is given a colour of its own.
    pieces.forEach(p => {
      if (p.cat !== 'soffit' || !p.board || p.board.kind === 'canopy' || p.board.kind === 'gableSoffit') return;
      const look = paintOf(p);
      if (look && (look.colour || (look.finish && look.finish !== 'pfm'))) return;
      if (!faceOf(p.fids[0]).soffitFollows) return;
      const fa = pieces.find(q => q.cat === 'fascia' && q.board && q.board.roofId === p.board.roofId && q.board.edge === p.board.edge
        && q.board.side === p.board.side);
      const fl = fa && paintOf(fa);
      if (!fl || !fl.colour) return;
      p.fids.forEach(fid => { faces[fid].colour = rgbOf(fl.colour); });
    });
    cellOf.forEach(({ pl, r, c }, fid) => {
      const look = cellLook(pl, r, c);
      if (look) wear(faces[fid], look, true);
    });
    // A cut line is inked only where the cells either side look different.
    const sig = l => (l ? `${l.finish || ''}|${l.colour || ''}` : '');
    cutsOf.forEach((cuts, fid) => {
      const cell = cellOf.get(fid);
      if (!cell) return;
      const { pl, r, c } = cell;
      const f = faces[fid];
      const seams = f.pts.map((q, i) => !!(f.seams && f.seams[i]));
      cuts.forEach(({ i, axis, v }) => {
        let r2 = r, c2 = c;
        if (axis === 'y') r2 = Math.abs(pl.rows[r + 1].v - v) < 1e-6 ? r + 1 : r - 1;
        else c2 = Math.abs(pl.cols[c + 1].v - v) < 1e-6 ? c + 1 : c - 1;
        const ok = r2 >= 0 && r2 + 1 < pl.rows.length && c2 >= 0 && c2 + 1 < pl.cols.length;
        seams[i] = ok && sig(cellLook(pl, r, c)) === sig(cellLook(pl, r2, c2));
      });
      if (seams.some(Boolean)) f.seams = seams; else delete f.seams;
    });
  }

  const faceOf = fid => V().state.whole.faces[fid];
  // A part's own finish and colour: its paint, or as built.
  const builtOf = p => kept[srcOf[p.fids[0]]];
  const builtFinish = p => { if (SPECIAL[p.cat] || BOARD[p.cat]) return p.finish0; const k = builtOf(p), f = faceOf(p.fids[0]); return typeof k.finish === 'string' ? k.finish : typeof f.wears === 'string' ? f.wears : null; };
  const nowFinish = p => { const l = paintOf(p); return (l && l.finish) || builtFinish(p); };
  const nowColour = p => {
    const l = paintOf(p);
    if (l && l.colour) return l.colour;
    // A board's as dressed (a soffit following its board).
    if (BOARD[p.cat] && faceOf(p.fids[0]) && faceOf(p.fids[0]).colour) return hex(faceOf(p.fids[0]).colour);
    return hex(builtOf(p).colour || [200, 200, 200]);
  };
  const materialOf = id => MATERIALS.find(m => m.id === id || (m.family && m.family.includes(id))) || null;
  const finishLabel = id => {
    if (isPanel(id)) { const q = panelParts(id); return `PANEL ${q.mat === 'wood' ? 'WOOD' : 'PFM'}${q.joint === 'gap' ? '' : ` ${q.joint.toUpperCase()}`}`; }
    const m = materialOf(id);
    if (m) return m.label;
    const f = id && WT() && WT().finishById ? WT().finishById(id) : null;
    return f && f.label ? String(f.label).toUpperCase() : 'FINISH';
  };
  const layerOf = p => p.layer || 'level';
  // A wall part's FINISH number now: the one it was moved onto, or as built.
  const nowNo = p => { const l = p && looks.get(p.key); return (l && l.no) || (p && p.no0) || null; };
  // The numbers worn now, each with its look (finish and colour), lowest first.
  function numbersNow() {
    const out = new Map();
    pieces.filter(q => q.cat === 'wall' && nowNo(q)).sort((a, b) => (layerOf(a) === 'level' ? 0 : 1) - (layerOf(b) === 'level' ? 0 : 1))
      .forEach(q => { const n = nowNo(q); if (!out.has(n)) out.set(n, { no: n, finish: nowFinish(q), colour: nowColour(q), count: 0 }); });
    pieces.forEach(q => { if (q.cat === 'wall' && layerOf(q) === 'level' && out.has(nowNo(q))) out.get(nowNo(q)).count += 1; });
    return [...out.values()].sort((a, b) => a.no - b.no);
  }
  const freeNo = () => Math.max(0, ...pieces.map(q => nowNo(q) || 0), ...[...looks.values()].map(l => l.no || 0)) + 1;
  // The parts ALL reaches: walls on the same FINISH number as it stands now
  // (rows with rows, strips with strips), or every part of the kind.
  function family(p) {
    if (p.cat !== 'wall') return pieces.filter(q => q.cat === p.cat);
    const no = nowNo(p);
    if (!no) { const id = nowFinish(p); return pieces.filter(q => q.cat === 'wall' && layerOf(q) === layerOf(p) && !nowNo(q) && nowFinish(q) === id); }
    return pieces.filter(q => q.cat === 'wall' && layerOf(q) === layerOf(p) && nowNo(q) === no);
  }
  const deckFamily = p => pieces.filter(q => q.cat === p.cat && q.deckId != null && q.deckId === p.deckId);
  // The gable's other rake (the same edge of the same roof, the far side of
  // the peak), or null.
  const rakeMate = p => (p && p.board && p.board.side
    ? pieces.find(q => q !== p && q.cat === p.cat && q.board && q.board.roofId === p.board.roofId && q.board.edge === p.board.edge
      && q.board.kind === p.board.kind && q.board.side && q.board.side !== p.board.side) || null : null);
  // Every board of the kind in the picked one's material and colour now.
  const sameLook = p => pieces.filter(q => q.cat === p.cat && nowFinish(q) === nowFinish(p) && nowColour(q) === nowColour(p));
  const boardsPicked = () => (picked ? [picked, ...extra.map(k => pieces.find(q => q.key === k)).filter(q => q && q !== picked && q.cat === picked.cat)] : []);
  function targets() {
    if (!picked) return [];
    if (byDeck && picked.deckId != null) return deckFamily(picked);
    if (all) return family(picked);
    if (!BOARD[picked.cat]) return [picked];
    if (boardMode === 'same') return sameLook(picked);
    const list = boardsPicked();
    if (boardMode === 'rakes') list.slice().forEach(p => { const m = rakeMate(p); if (m && !list.includes(m)) list.push(m); });
    return list;
  }

  // ── CHANGING ────────────────────────────────────────────────────────────
  function texFor(f) {
    if (f.tex) return f.tex;
    if (f.panelFrame && f.panelFrame.tex) return f.panelFrame.tex;
    const n = normalOf(f.pts);
    const l = Math.hypot(n.x, n.z);
    if (l < 0.5) return f.tex;
    return { ax: { x: -n.z / l, z: n.x / l }, ox: f.pts[0].x, oz: f.pts[0].z };
  }

  // ── PANEL ROWS, SHIFT AND GAP SHADE (jb, 6 Dec 2026) ─────────────────
  // A part's panel layout: its own, else the drafter's for the wall piece.
  const panelFrameOfPart = p => { const f = p && p.fids.length ? faceOf(p.fids[0]) : null; return f && f.panelFrame ? f.panelFrame : null; };
  const panelBuiltOf = p => { const fr = panelFrameOfPart(p); return fr && fr.set ? fr.set : null; };
  const panelSetOf = p => { const l = looks.get(p.key); return { ...(panelBuiltOf(p) || {}), ...((l && l.panel) || {}) }; };
  // Which way along the wall piece the screen's right is (the frame runs
  // from the wall's start, which may be either end as you look at it).
  const panelRightSign = p => {
    const fr = panelFrameOfPart(p), pl = p.plane;
    if (!fr || !pl || !pl.r) return 1;
    return fr.tex.ax.x * pl.r.x + fr.tex.ax.z * pl.r.z < 0 ? -1 : 1;
  };
  function panelChange(fn) { apply({ panel: fn }); }
  const zTop = () => Math.max(0, ...[...looks.values()].map(l => l.z || 0));
  const zLow = () => Math.min(0, ...[...looks.values()].map(l => l.z || 0));
  const snapshot = () => ({ splits: splits.map(s => ({ ...s })), looks: new Map([...looks].map(([k, o]) => [k, { ...o }])),
    picked: picked ? picked.key : null });
  function remember() { undo.push(snapshot()); }
  function reselect(key) { picked = key ? pieces.find(p => p.key === key) || null : null; }

  // The last painted goes in front.
  function apply(change) {
    const list = targets();
    if (!list.length) return;
    remember();
    const z = zTop() + 1;
    // THIS PIECE on a wall that shares its number: it goes onto a new number
    // of its own, so CHANGE FINISH n leaves it alone from now on.
    const own = !all && !byDeck && list.length === 1 && list[0].cat === 'wall' && nowNo(list[0])
      && family(list[0]).length > 1 && (change.finish || change.colour) ? freeNo() : null;
    list.forEach(p => {
      const look = { ...(looks.get(p.key) || {}) };
      if (own) look.no = own;
      if (change.finish && (p.cat === 'wall' || (SPECIAL[p.cat] && specialOk(p.cat, change.finish))
        || (BOARD[p.cat] && BOARD_MATS[p.cat].includes(change.finish)))) look.finish = change.finish;
      if (change.colour) look.colour = change.colour;
      if (change.panel && p.cat === 'wall') {
        const next = { ...panelSetOf(p), ...change.panel(panelSetOf(p), p) };
        const pn = WT() && WT().normalizePanelLayout ? WT().normalizePanelLayout(next) : next;
        const built = panelBuiltOf(p);
        if (JSON.stringify(pn || null) === JSON.stringify(built || null)) delete look.panel; else look.panel = pn || {};
      }
      look.z = z;
      looks.set(p.key, look);
    });
    dress();
    changed();
  }

  // ONTO A NUMBER IN USE (the FINISH chips): the part -- or, with ALL on,
  // every part on its number -- takes that number and its look.
  function useNumber(no) {
    const row = numbersNow().find(r => r.no === no);
    const list = targets().filter(p => p.cat === 'wall');
    if (!row || !list.length) return;
    remember();
    const z = zTop() + 1;
    list.forEach(p => looks.set(p.key, { ...(looks.get(p.key) || {}), finish: row.finish, colour: row.colour, no, z }));
    dress();
    changed();
  }

  // BRING FORWARD / SEND BACK: in front of, or behind, every part it crosses.
  function order(front) {
    const list = targets().filter(p => p.plane && paintOf(p));
    if (!list.length) return;
    remember();
    const z = front ? zTop() + 1 : zLow() - 1;
    list.forEach(p => looks.set(p.key, { ...looks.get(p.key), z }));
    dress();
    changed();
  }
  // Is the picked part in front where it crosses a painted part?
  function inFront(p) {
    const me = paintOf(p);
    if (!me || !p.plane) return null;
    const other = pieces.filter(q => q.plane === p.plane && layerOf(q) !== layerOf(p) && paintOf(q)
      && q.region.y0 < p.region.y1 && q.region.y1 > p.region.y0 && q.region.t0 < p.region.t1 && q.region.t1 > p.region.t0);
    if (!other.length) return null;
    const mine = me.z || 0;
    return other.every(q => (layerOf(p) === 'upright' ? mine >= (paintOf(q).z || 0) : mine > (paintOf(q).z || 0)));
  }

  function restore(snap) {
    splits = snap.splits.map(s => ({ ...s }));
    looks = new Map([...snap.looks].map(([k, o]) => [k, { ...o }]));
    rebuild(null);
    reselect(snap.picked);
  }

  function undoOne() {
    const step = undo.pop();
    if (!step) return;
    restore(step);
    changed();
  }

  function resetAll() {
    if (!splits.length && !looks.size) return;
    remember();
    const key = picked ? picked.key : null;
    splits = []; looks = new Map();
    rebuild(null);
    reselect(key);
    changed();
  }

  // The faces were changed: the painters take them again.
  function changed() {
    V().useFaces();
    paint();
    document.body.dataset.extfinChanges = String(edits().length);
    document.body.dataset.extfinSplits = String(splits.length);
    window.dispatchEvent(new Event('draft-viewer-finishes'));
  }

  // What differs from the house as drawn, face by face.
  function edits() {
    const out = [];
    V().state.whole.faces.forEach((f, fid) => {
      const k = kept[srcOf[fid]];
      if (!k || !(pieceOf.has(fid) || uprightOf.has(fid))) return;
      const c0 = k.colour ? hex(k.colour) : '', c1 = f.colour ? hex(f.colour) : '';
      if (f.finish !== k.finish || c0 !== c1 || !!f.off !== !!k.off) out.push({ fid, finish: finishId(f), colour: c1, ...(f.off ? { off: true } : {}) });
    });
    return out;
  }
  // The customer's choices to keep: the lines, then each part's paint (and
  // the faces as they came out, for a copy saved before parts had keys).
  const choices = () => ({
    splits: splits.map(s => (s.dir === 'v' ? { id: s.id, plane: s.plane, dir: 'v', end: s.end, d: s.d, grp: s.grp }
      : { id: s.id, plane: s.plane, h: s.h, grp: s.grp })),
    looks: [...looks].filter(([, l]) => l.finish || l.colour || l.panel).map(([key, l]) => ({ key, ...l })),
    edits: edits(),
  });
  const okColour = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  function restoreChoices(c, opts = {}) {
    if (!c || !orig.length) return;
    splits = []; looks = new Map(); nextSplit = 1;
    const ids = new Set();
    (Array.isArray(c.splits) ? c.splits : []).forEach(s => {
      if (!s || !planes.has(s.plane)) return;
      const id = Number.isInteger(s.id) && s.id > 0 && !ids.has(s.id) ? s.id : null;
      const v = s.dir === 'v';
      if (!Number.isFinite(v ? s.d : s.h)) return;
      const one = v ? { id, plane: s.plane, dir: 'v', end: s.end === 'R' ? 'R' : 'L', d: s.d } : { id, plane: s.plane, h: s.h };
      one.grp = Number.isFinite(s.grp) ? s.grp : 0;
      splits.push(one);
      if (id) ids.add(id);
    });
    nextSplit = Math.max(0, ...ids) + 1;
    splits.forEach(s => { if (!s.id) s.id = nextSplit++; if (!s.grp) s.grp = s.id; });
    nextSplit = Math.max(nextSplit, ...splits.map(s => s.grp + 1));
    rebuild(null);
    const keys = new Set(pieces.map(p => p.key));
    if (Array.isArray(c.looks)) {
      // A copy saved when the fascia and the soffit were one piece each: its
      // look on every board.
      const looksIn = c.looks.flatMap(l => (l && BOARD[l.key] && !keys.has(l.key)
        ? pieces.filter(q => q.cat === l.key).map(q => ({ ...l, key: q.key })) : [l]));
      looksIn.forEach(l => {
        if (!l || !keys.has(l.key)) return;
        const p = pieces.find(q => q.key === l.key);
        const look = {};
        if (typeof l.finish === 'string' && ((p.cat === 'wall' && materialOf(l.finish)) || (SPECIAL[p.cat] && specialOk(p.cat, l.finish))
          || (BOARD[p.cat] && BOARD_MATS[p.cat].includes(l.finish)))) look.finish = l.finish;
        if (okColour(l.colour)) look.colour = l.colour.toLowerCase();
        if (Number.isFinite(l.z)) look.z = l.z;
        const pn = WT() && WT().normalizePanelLayout ? WT().normalizePanelLayout(l.panel) : null;
        if (pn && p.cat === 'wall') look.panel = pn;
        if (p.cat === 'wall' && Number.isInteger(l.no) && l.no > 0 && l.no < 1000) look.no = l.no;
        if (look.finish || look.colour || look.panel) looks.set(l.key, look);
      });
    } else {
      const faces = V().state.whole.faces;
      (Array.isArray(c.edits) ? c.edits : []).forEach(e => {
        const p = e && Number.isInteger(e.fid) ? pieceOf.get(e.fid) : null;
        if (!p || looks.has(p.key)) return;
        const look = {};
        if (typeof e.finish === 'string' && p.cat === 'wall' && materialOf(e.finish) && e.finish !== finishId(faces[e.fid])) look.finish = e.finish;
        if (okColour(e.colour)) look.colour = e.colour.toLowerCase();
        if (look.finish || look.colour) looks.set(p.key, look);
      });
    }
    dress();
    if (opts.quiet) return;
    V().useFaces();
    paint();
  }

  // ── SPLIT AT HEIGHT / SPLIT AT DISTANCE ─────────────────────────────────
  // The customer's line on the picked part: a row's top or bottom, a
  // strip's right or left side.
  const upright = p => layerOf(p) === 'upright';
  function activeSplit() {
    if (!picked || !picked.plane) return null;
    const [a, b] = upright(picked) ? [picked.cHiId, picked.cLoId] : [picked.hiId, picked.loId];
    const id = a[0] === 's' ? a : b[0] === 's' ? b : null;
    return id ? splits.find(s => `s${s.id}` === id) || null : null;
  }
  const inRange = (pl, s) => {
    const x = splitAt(s);
    return s.dir === 'v' ? x > pl.tlo + IN - 1e-6 && x < pl.thi - IN + 1e-6 : x > pl.lo + IN - 1e-6 && x < pl.hi - IN + 1e-6;
  };
  const roundIn = h => Math.round(h * 12) / 12;
  const STRIP_DEFAULT_FT = 1;

  function addSplit() {
    if (!picked || !picked.plane) return;
    const pl = picked.plane, rg = picked.region;
    let s;
    if (upright(picked)) {
      // A strip a foot wide at the picked part's end of the wall (a corner
      // column), else a foot in from its left side; a narrow one in two.
      const atR = Math.abs(rg.t1 - pl.thi) < 1e-3 && Math.abs(rg.t0 - pl.tlo) > 1e-3;
      if (rg.t1 - rg.t0 < 2 * STRIP_DEFAULT_FT + IN) s = { dir: 'v', end: 'L', d: roundIn((rg.t0 + rg.t1) / 2 - pl.tlo) };
      else if (atR) s = { dir: 'v', end: 'R', d: STRIP_DEFAULT_FT };
      else s = { dir: 'v', end: 'L', d: roundIn(rg.t0 - pl.tlo + STRIP_DEFAULT_FT) };
    } else {
      const r = ref(pl);
      let h = SPLIT_DEFAULT_FT;
      if (!(r + h > rg.y0 + IN && r + h < rg.y1 - IN)) h = roundIn((rg.y0 + rg.y1) / 2 - r);
      s = { h };
    }
    if (!inRange(pl, { ...s, plane: pl.key })) return;
    remember();
    const prev = pieces;
    const grp = nextSplit;
    const planesHit = all ? [...new Set(family(picked).filter(p => p.plane).map(p => p.plane))] : [pl];
    let mine = null;
    planesHit.forEach(q => {
      const one = { ...s, plane: q.key };
      if (!inRange(q, one)) return;
      if (splits.some(o => o.plane === q.key && (o.dir === 'v') === (s.dir === 'v') && Math.abs(splitAt(o) - splitAt(one)) < NEAR)) return;
      const made = { id: nextSplit++, grp, ...one };
      splits.push(made);
      if (q === pl) mine = made;
    });
    if (!mine) { undo.pop(); return; }
    rebuild(prev);
    // Picked after: the part below the new line (a wainscot is the usual), or
    // the new strip at the wall's end (a corner column).
    const id = `s${mine.id}`;
    const same = p => p.plane === pl && layerOf(p) === layerOf(picked);
    if (s.dir === 'v') {
      const want = mine.end === 'R' ? 'cLoId' : 'cHiId';
      picked = pieces.find(p => same(p) && p[want] === id && p.sub === picked.sub) || pieces.find(p => same(p) && p[want] === id) || null;
    } else {
      picked = pieces.find(p => same(p) && p.hiId === id) || pieces.find(p => same(p) && p.loId === id) || null;
    }
    changed();
  }

  const moving = s => (all ? splits.filter(o => o.grp === s.grp) : [s]);

  // Move the line (and with ALL on, its fellows) to `val`: feet above the
  // floor, or from the end it is measured from.
  function moveSplit(val, opts = {}) {
    const s = activeSplit();
    if (!s) return false;
    const pl = planes.get(s.plane);
    const v = s.dir === 'v';
    const fit = (q, x) => {
      x = roundIn(x);
      if (v) return Math.max(IN, Math.min(q.thi - q.tlo - IN, x));
      return Math.max(q.lo + IN - ref(q), Math.min(q.hi - IN - ref(q), x));
    };
    const want = fit(pl, val);
    if (Math.abs(want - valOf(s)) < 1e-6) return false;
    if (!opts.quiet) remember();
    const sides = v ? ['cHiId', 'cLoId'] : ['hiId', 'loId'];
    const side = picked[sides[0]] === `s${s.id}` ? sides[0] : sides[1];
    const sub = picked.sub, layer = layerOf(picked);
    const prev = pieces;
    if (!all && splits.some(o => o !== s && o.grp === s.grp)) s.grp = nextSplit++;
    moving(s).forEach(o => {
      const q = planes.get(o.plane);
      if (v) o.d = fit(q, want); else o.h = fit(q, want);
    });
    rebuild(prev);
    const same = p => p.plane === pl && layerOf(p) === layer && p[side] === `s${s.id}`;
    picked = pieces.find(p => same(p) && p.sub === sub) || pieces.find(same) || null;
    changed();
    return true;
  }
  // Nudge by an inch: up / down, or to the right / left as seen.
  function nudge(step) {
    const s = activeSplit();
    if (!s) return;
    if (s.dir === 'v') moveSplit(s.d + (s.end === 'R' ? -step : step) * IN);
    else moveSplit(s.h + step * IN);
  }

  function removeSplit() {
    const s = activeSplit();
    if (!s) return;
    remember();
    const gone = moving(s);
    // The joined part takes the paint of the part that was picked.
    const keep = looks.get(picked.key);
    const plane = picked.plane, layer = layerOf(picked);
    const cy = (picked.region.y0 + picked.region.y1) / 2, ct = (picked.region.t0 + picked.region.t1) / 2;
    const prev = pieces;
    splits = splits.filter(o => !gone.includes(o));
    rebuild(prev);
    picked = pieces.find(p => p.plane === plane && layerOf(p) === layer
      && cy >= p.region.y0 && cy < p.region.y1 && ct >= p.region.t0 && ct < p.region.t1) || null;
    if (picked) {
      if (keep) looks.set(picked.key, { ...keep }); else looks.delete(picked.key);
      dress();
    }
    changed();
  }

  const F = () => window.DraftFormatters;
  const showFt = h => (F() ? F().formatArchitecturalInches(Math.round(h * 12)) : `${Math.round(h * 12)}"`);
  function typedHeight(text) {
    const r = F() ? F().parseArchitecturalLength(String(text || '').trim()) : null;
    if (!r || !r.ok || !Number.isFinite(r.inches)) return false;
    return moveSplit(r.inches / 12);
  }
  const fromWords = s => {
    const pl = planes.get(s.plane);
    if (s.dir === 'v') return `from the ${s.end === 'R' ? 'right' : 'left'} end`;
    return pl && Number.isFinite(pl.floor) ? 'from the floor' : 'from the bottom';
  };

  // The same, part by part and in words, for the drafter: which part, as
  // drawn, and as picked.
  const words = (p, finish, colour, no) => `${no ? `FINISH ${no} · ` : ''}${p.cat === 'wall' && finish ? `${finishLabel(finish).toLowerCase()} · `
    : SPECIAL[p.cat] && finish ? `${specialLabel(p.cat, finish).toLowerCase()} · `
      : BOARD[p.cat] && finish ? `${boardLabel(finish).toLowerCase()} · ` : ''}${colour}`;
  function changes() {
    // The customer's lines first (the parts are named by them).
    const lines = splits.map(sp => {
      const pl = planes.get(sp.plane);
      return { piece: pl ? pl.name : 'WALL', was: 'one piece',
        now: `split ${sp.dir === 'v' ? 'upright at' : 'at'} ${showFt(valOf(sp))} ${fromWords(sp)}` };
    });
    const panelWords = p => {
      const l = looks.get(p.key);
      if (!l || !l.panel || !isPanel(nowFinish(p))) return '';
      const q = panelSetOf(p), W = WT();
      const bits = [`${W && W.panelRowsOf ? W.panelRowsOf(q) : 2} rows`];
      if (q.dx) bits.push(`shifted ${showFt(Math.abs(q.dx))} along`);
      if (q.dy) bits.push(`${showFt(Math.abs(q.dy))} ${q.dy > 0 ? 'up' : 'down'}`);
      if (q.gap != null) bits.push(`gap shade ${Math.round(q.gap * 100)}%`);
      return ` · ${bits.join(', ')}`;
    };
    // A FINISH NUMBER CHANGED (CHANGE FINISH n): one line for the number,
    // not one for each of its parts -- the drafter changes one row.
    const built = new Map();
    pieces.forEach(p => {
      if (p.cat === 'wall' && p.no0 && !built.has(p.no0)) built.set(p.no0, { finish: builtFinish(p), colour: hex(builtOf(p).colour || [200, 200, 200]) });
    });
    const rowsChanged = new Set();
    const rowLines = [];
    numbersNow().forEach(r => {
      const b = built.get(r.no);
      if (!b || (b.finish === r.finish && b.colour === r.colour)) return;
      rowsChanged.add(r.no);
      rowLines.push({ piece: `FINISH ${r.no} (${r.count} part${r.count === 1 ? '' : 's'})`,
        was: words({ cat: 'wall' }, b.finish, b.colour), now: words({ cat: 'wall' }, r.finish, r.colour) });
    });
    return lines.concat(rowLines, pieces.filter(p => {
      if (!paintOf(p)) return false;
      if (p.cat !== 'wall' || !p.no0 || nowNo(p) !== p.no0) return true;
      // On its own number still: told by the number's line, or unchanged.
      // A PANEL part whose rows, joints or gap moved is told on its own line.
      return (!rowsChanged.has(p.no0) && !(nowFinish(p) === builtFinish(p) && nowColour(p) === hex(builtOf(p).colour || [200, 200, 200])))
        || !!panelWords(p);
    }).map(p => ({
      piece: p.name,
      was: words(p, builtFinish(p), hex(builtOf(p).colour || [200, 200, 200]), p.no0),
      now: words(p, nowFinish(p), nowColour(p), nowNo(p)) + panelWords(p),
    })));
  }

  // ── YOUR CHOICES: SAVE MY CHOICES and EMAIL TO DRAFTER ─────────────────
  // (jb, 3 Dec 2026: "when they change stuff can you make it so they can
  // SAVE what they changes and send me the file - less work for me"; the
  // button reads EMAIL TO DRAFTER; "use that email or ask them to enter an
  // email if there isn't one".) Only on a house a drafter saved for a
  // customer (locked-copy.js): the same file under the same name, with the
  // picks in its `customer` part. Free. The drafter opens it in
  // ROUGH-DRAFTER with the pad code and is shown the list.
  const lockedNow = () => V().state.lockedFile || null;
  const drafterOf = file => {
    const keptTo = file && file.customer && typeof file.customer.drafterEmail === 'string' ? file.customer.drafterEmail : '';
    const d = (viewOf && viewOf.drafter) || {};
    return { name: String(d.name || ''), email: keptTo || String(d.email || '') };
  };
  let viewOf = null;   // the open copy's drafter, read from its view
  async function readDrafter() {
    viewOf = null;
    const file = lockedNow();
    if (!file || !window.DraftLockedCopy) return;
    try { const view = await window.DraftLockedCopy.openView(file); viewOf = { drafter: view.drafter || {} }; } catch (e) { viewOf = null; }
    showMine();
  }

  function withChoices(extra = {}) {
    const file = lockedNow();
    const was = file.customer || {};
    const customer = {
      // The splits first: the edits are on the faces they make.
      splits: choices().splits,
      // Each part's paint by its key, FINISH number and all (6 Dec 2026):
      // opened again, a part moved onto another number is still on it.
      // And the PANEL layout with it (rows, joint shift, gap shade): the
      // edits carry finish and colour face by face only.
      looks: choices().looks,
      edits: edits(),
      changes: changes(),
      at: new Date().toISOString(),
      from: typeof extra.from === 'string' ? extra.from : (was.from || ''),
      drafterEmail: typeof extra.drafterEmail === 'string' ? extra.drafterEmail : (was.drafterEmail || ''),
    };
    // Their REAL ESTATE PLAN sheet (realestate.js CHANGE SHEET) rides along.
    if (was.sheet) customer.sheet = was.sheet;
    const next = { ...file, customer };
    V().state.lockedFile = next;
    return next;
  }
  const fileName = () => `${String(V().state.name || 'house').replace(/\.(draft|json|zip)$/i, '').replace(/[\\/:*?"<>|]+/g, '-') || 'house'}.draft`;
  const blobOf = obj => new Blob([JSON.stringify(obj)], { type: 'application/json' });

  function say(text, warn) {
    const el = $('extfin-said');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('warn', !!warn);
  }

  let busy = false;
  async function saveMine() {
    if (busy || !lockedNow()) return null;
    busy = true;
    try {
      const obj = withChoices();
      const file = { name: fileName(), mime: 'application/json', blob: blobOf(obj) };
      if (!await V().writeOut(file)) { say('Not saved.'); return null; }
      say(`Saved ${file.name} with your choices.`);
      document.body.dataset.choicesSaved = file.name;
      return file;
    } catch (e) {
      say(`Could not save: ${e && e.message ? e.message : e}`, true);
      return null;
    } finally {
      busy = false;
    }
  }

  function showSend(show) {
    const box = $('extfin-send');
    if (!box) return;
    box.hidden = !show;
    $('extfin-email').classList.toggle('lit', show);
    if (show) {
      const d = drafterOf(lockedNow());
      $('extfin-to').value = d.email;
      const was = lockedNow() && lockedNow().customer;
      if (was && was.from && !$('extfin-from').value) $('extfin-from').value = was.from;
      say(d.email ? `Goes to ${d.name ? `${d.name}, ` : ''}${d.email}.` : 'Type the drafter\'s email.');
      (d.email ? $('extfin-from') : $('extfin-to')).focus();
    }
  }

  async function sendMine() {
    if (busy || !lockedNow()) return false;
    const B = window.DraftBackupEmail;
    const to = $('extfin-to').value.trim(), from = $('extfin-from').value.trim();
    if (!V().validEmail(to)) { say('Type the drafter\'s email, like name@example.com.', true); $('extfin-to').focus(); return false; }
    if (!B) { say('Email is not available here. SAVE MY CHOICES and send the file yourself.', true); return false; }
    busy = true;
    $('extfin-send-go').disabled = true;
    try {
      // An address the customer typed stays in their copy (jb: "record the
      // DRAFTER EMAIL"); the drafter's own is in the view already.
      const drawn = String((viewOf && viewOf.drafter && viewOf.drafter.email) || '');
      const obj = withChoices({ from, drafterEmail: to.toLowerCase() === drawn.toLowerCase() ? '' : to });
      await B.sendFile({ to, name: fileName(), blob: blobOf(obj), progress: t => say(t) });
      document.body.dataset.choicesSent = to;
      showSend(false);
      say(`Sent to ${to}. Thank you!`);
      return true;
    } catch (e) {
      say(`Could not send: ${e && e.message ? e.message : e}. SAVE MY CHOICES keeps them on this computer.`, true);
      return false;
    } finally {
      busy = false;
      $('extfin-send-go').disabled = false;
    }
  }

  function showMine() {
    const box = $('extfin-mine');
    if (!box) return;
    box.hidden = !lockedNow();
  }

  // ── SAVE TO DRAWING (jb, 6 Dec 2026) ──────────────────────────────────
  // jb: "i think i will probably use this method to change the EXT sometimes
  // too"; on the plan, "ya lets try it". On the drafter's own house (never a
  // customer's locked copy) the picks go into the drawing itself
  // (save-to-drawing.js): opened from ROUGH-DRAFTER they go back to that tab
  // as one UNDO step, opened from a file the .draft is saved again. The
  // house is then built again from the drawing, so what shows is what was
  // saved.
  const drawingNow = () => {
    const st = V().state;
    return !st.lockedFile && st.saved && Array.isArray(st.saved.walls) ? st.saved : null;
  };
  const facesOf = p => p.fids.map(fid => faceOf(fid)).filter(Boolean);
  // A wall part's own paint that differs from its number's: it has left it.
  const offItsNumber = (p, rowNow) => {
    const l = paintOf(p);
    if (!l || !(l.finish || l.colour)) return false;
    const n = nowNo(p);
    if (n !== p.no0) return true;
    const r = rowNow.get(n);
    return !r || r.finish !== nowFinish(p) || r.colour !== nowColour(p);
  };
  // The level parts in front of a strip on its wall: where they cross it,
  // the strip's rectangle stops.
  function stripRects(p, h0, h1, floor) {
    const z = (paintOf(p) || {}).z || 0;
    let spans = [[h0, h1]];
    pieces.filter(q => q.plane === p.plane && layerOf(q) === 'level' && paintOf(q) && (paintOf(q).z || 0) > z
      && q.region.t0 < p.region.t1 - NEAR && q.region.t1 > p.region.t0 + NEAR).forEach(q => {
      const a = q.region.y0 - floor, b = q.region.y1 - floor;
      spans = spans.flatMap(([lo, hi]) => (b <= lo || a >= hi ? [[lo, hi]] : [[lo, Math.min(hi, a)], [Math.max(lo, b), hi]]))
        .filter(([lo, hi]) => hi - lo > NEAR);
    });
    return spans;
  }
  function drawingChanges() {
    const notes = [], also = [];
    const exterior = new Set();
    V().state.whole.faces.forEach(f => { if (f.wallRef) exterior.add(f.wallRef.id); if (f.gableRef) exterior.add(f.gableRef.id); });
    const walls = pieces.filter(p => p.cat === 'wall');
    // The areas each number wore as built.
    const numbers = {};
    walls.forEach(p => {
      if (!p.no0) return;
      const list = numbers[p.no0] || (numbers[p.no0] = []);
      facesOf(p).forEach(f => { if (f.area && !list.includes(f.area)) list.push(f.area); });
    });
    // CHANGE FINISH n: a number whose look is not what it was built in.
    const built = new Map();
    walls.slice().sort((a, b) => (layerOf(a) === 'level' ? 0 : 1) - (layerOf(b) === 'level' ? 0 : 1)).forEach(p => {
      if (p.no0 && !built.has(p.no0)) built.set(p.no0, { finish: builtFinish(p), colour: hex(builtOf(p).colour || [200, 200, 200]) });
    });
    const rowNow = new Map(numbersNow().map(r => [r.no, r]));
    const rows = [];
    built.forEach((b, no) => {
      const r = rowNow.get(no);
      if (r && (r.finish !== b.finish || r.colour !== b.colour)) rows.push({ no, finish: r.finish, colour: r.colour });
    });
    // PARTS OFF THEIR NUMBER: where each lands, wall by wall.
    const parts = [];
    walls.filter(p => offItsNumber(p, rowNow)).forEach(p => {
      const pl = p.plane;
      const whole = !pl || (Math.abs(p.region.y0 - pl.lo) < NEAR && Math.abs(p.region.y1 - pl.hi) < NEAR
        && Math.abs(p.region.t0 - pl.tlo) < NEAR && Math.abs(p.region.t1 - pl.thi) < NEAR);
      const groups = new Map();
      facesOf(p).forEach(f => {
        const k = f.gableRef ? `g|${f.gableRef.id}|${f.gableRef.part}` : f.wallRef && !f.wallRef.end ? `w|${f.wallRef.id}|${f.wallRef.side}` : null;
        if (!k) return;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(f);
      });
      const out = [];
      // A whole piece moves its areas, and the drawing keeps one finish an
      // area: where the area shows in another part too, that part takes it
      // too, and the panel says which.
      const alsoTook = (areas, gable) => {
        const mine = new Set(p.fids);
        const others = new Set();
        V().state.whole.faces.forEach((f, fid) => {
          if (mine.has(fid)) return;
          const hit = gable ? f.gableRef && f.gableRef.id === gable.id && f.gableRef.part === gable.part : areas.includes(f.area);
          if (!hit) return;
          const q = pieceOf.get(fid);
          if (q && q.cat === 'wall' && !offItsNumber(q, rowNow)) others.add(q.name);
        });
        if (others.size) also.push(`${p.name}: the drawing keeps one finish there, so ${[...others].join(', ')} took it too.`);
      };
      // Only a wall this part lies on: a corner's edge of the wall round it
      // (the skin runs on past the corner) is not that wall's.
      const along = f => { const m = normalOf(f.pts), r = f.wallRef; return !r || Math.abs(m.x * r.ux + m.z * r.uz) < 0.1; };
      groups.forEach((fs, k) => {
        if (k[0] === 'w' && !fs.some(along)) return;
        const areas = [...new Set(fs.filter(f => k[0] !== 'w' || along(f)).map(f => f.area).filter(Boolean))];
        if (k[0] === 'g') {
          if (!whole) { notes.push(`${p.name}: a gable takes one finish, so its split stays in 3D.`); return; }
          const gable = { id: fs[0].gableRef.id, part: fs[0].gableRef.part };
          alsoTook(areas, gable);
          out.push({ kind: 'gable', wallId: gable.id, part: gable.part, areas });
          return;
        }
        const ref = fs[0].wallRef;
        if (whole) { alsoTook(areas, null); out.push({ kind: 'whole', wallId: ref.id, side: ref.side, areas }); return; }
        if (layerOf(p) === 'level' && !areas.some(a => a.startsWith('s:'))) {
          if (areas.every(a => a.startsWith('h:'))) { notes.push(`${p.name}: a split in the heel band stays in 3D.`); return; }
          out.push({ kind: 'band', wallId: ref.id, side: ref.side, areas,
            lowFt: Math.max(0, p.region.y0 - ref.sill), highFt: p.region.y1 - ref.sill, toTop: p.region.y1 >= ref.head - NEAR });
          return;
        }
        // A rectangle on the wall: along it from the faces this part has on
        // it, up it from the part's own heights.
        const N = pl.n;
        let s0 = Infinity, s1 = -Infinity;
        fs.forEach(f => {
          const m = normalOf(f.pts);
          if (Math.abs(m.x * N.x + m.z * N.z) < 0.9) return;
          f.pts.forEach(q => { const s = (q.x - ref.ox) * ref.ux + (q.z - ref.oz) * ref.uz; s0 = Math.min(s0, s); s1 = Math.max(s1, s); });
        });
        if (!(s1 > s0) || !Number.isFinite(ref.floor)) return;
        const floor = ref.floor;
        const spans = layerOf(p) === 'upright' ? stripRects(p, p.region.y0 - floor, p.region.y1 - floor, floor)
          : [[p.region.y0 - floor, p.region.y1 - floor]];
        out.push({ kind: 'special', wallId: ref.id, side: ref.side, areas, rects: spans.map(([h0, h1]) => ({ s0, s1, h0, h1 })) });
      });
      if (out.length) parts.push({ name: p.name, no: nowNo(p), finish: nowFinish(p), colour: nowColour(p), z: (paintOf(p) || {}).z || 0, pieces: out });
    });
    // PANEL rows, shift and gap shade: the wall piece's own.
    const panels = [];
    walls.forEach(p => {
      const l = looks.get(p.key);
      if (!l || !l.panel) return;
      const ids = new Set();
      facesOf(p).forEach(f => { const r = f.wallRef && !f.wallRef.end ? f.wallRef.id : f.gableRef ? f.gableRef.id : null; if (r) ids.add(r); });
      ids.forEach(wallId => panels.push({ wallId, panel: { ...l.panel } }));
    });
    return { exterior: [...exterior], numbers, rows, parts, panels, notes, also, trim: trimChanges(also) };
  }

  // THE REST OF THE HOUSE: fascia, soffit, roof, window frames, doors,
  // decks and railings, each where the drawing keeps it (save-to-drawing.js).
  function trimChanges(also) {
    const out = { fascia: null, soffit: null, boards: [], roofLooks: [], frames: null, roofs: [], doors: [], allDoors: null, decks: [], railings: [] };
    // Only what was picked: a look's own colour (and a deck's or railing's
    // own material or type), never one read back off the faces.
    const pk = p => paintOf(p) || {};
    const moved = p => !!(pk(p).colour || (SPECIAL[p.cat] && pk(p).finish && pk(p).finish !== p.finish0));
    const colourOf = p => pk(p).colour || null;
    const changedOf = cat => pieces.filter(p => p.cat === cat && moved(p));
    const one = cat => { const list = changedOf(cat).filter(colourOf); return list.length ? colourOf(list[list.length - 1]) : null; };
    // FASCIA and SOFFIT: every board one new look (ALL) = the roofs' own;
    // else each board changed on its own edge (roof.edgeTrim).
    ['fascia', 'soffit'].forEach(cat => {
      const list = pieces.filter(p => p.cat === cat);
      const ch = list.filter(p => paintOf(p));
      if (!ch.length) return;
      const lookOf = p => ({ ...(pk(p).finish ? { finish: pk(p).finish } : {}), ...(pk(p).colour ? { colour: pk(p).colour } : {}) });
      const sig = p => JSON.stringify(lookOf(p));
      if (ch.length === list.length && new Set(ch.map(sig)).size === 1) { out[cat] = lookOf(ch[0]); return; }
      ch.forEach(p => {
        const b = p.board;
        if (!b) return;
        if (b.edge == null) { out.roofLooks.push({ roofId: b.roofId, part: cat, ...lookOf(p) }); return; }
        out.boards.push({ roofId: b.roofId, edge: b.edge, side: b.side || null, part: cat, finish: lookOf(p).finish || null, colour: lookOf(p).colour || null });
      });
    });
    out.frames = one('frame');
    // A ROOF is one colour in the drawing: a plane picked alone takes its
    // whole roof with it.
    const roofsDone = new Map();
    changedOf('roof').forEach(p => {
      facesOf(p).forEach(f => { if (f.roofId != null && !roofsDone.has(f.roofId)) roofsDone.set(f.roofId, { colour: colourOf(p), name: p.name }); });
    });
    roofsDone.forEach((v, roofId) => {
      out.roofs.push({ roofId, colour: v.colour });
      const others = pieces.filter(q => q.cat === 'roof' && !moved(q) && facesOf(q).some(f => f.roofId === roofId)).map(q => q.name);
      if (others.length) also.push(`${v.name}: a roof is one colour in the drawing, so ${others.join(', ')} took it too.`);
    });
    // DOORS: all of them one colour = MAIN DOORS; else each its own.
    const doors = pieces.filter(p => p.cat === 'door');
    const fenOf = p => { const f = facesOf(p).find(q => q.swing && (q.swing.door || q.swing).fenId); return f ? (f.swing.door || f.swing).fenId : null; };
    const changedDoors = doors.filter(moved);
    if (changedDoors.length && changedDoors.length === doors.length && new Set(changedDoors.map(colourOf)).size === 1) out.allDoors = colourOf(changedDoors[0]);
    else changedDoors.forEach(p => { const id = fenOf(p); if (id) out.doors.push({ fenId: id, colour: colourOf(p) }); });
    // DECKS and RAILINGS: their own records.
    ['decktop', 'deckside'].forEach(cat => changedOf(cat).forEach(p => {
      const deckId = p.key.split('|')[1];
      out.decks.push({ deckId, part: cat === 'decktop' ? 'top' : 'side', finish: pk(p).finish || null, colour: colourOf(p) });
    }));
    changedOf('railing').forEach(p => out.railings.push({ railingId: p.key.split('|')[1], infill: pk(p).finish || null, colour: colourOf(p) }));
    return out;
  }

  // MODEL took it? Opened by ROUGH-DRAFTER's OPEN IN 3D, the drawing goes
  // back to that tab; it answers with the drawing as it stands after.
  function toDrafter(patch) {
    const opener = window.opener;
    if (new URLSearchParams(location.search).get('from') !== 'drafter' || !opener || opener.closed) return Promise.resolve(null);
    const id = `save${Date.now()}`;
    return new Promise(done => {
      const hear = e => {
        if (e.origin !== location.origin || !e.data || e.data.type !== 'draft-viewer-finishes-saved' || e.data.id !== id) return;
        window.removeEventListener('message', hear);
        clearTimeout(wait);
        done(e.data.ok ? { drawing: e.data.drawing || null } : null);
      };
      const wait = setTimeout(() => { window.removeEventListener('message', hear); done(null); }, 4000);
      window.addEventListener('message', hear);
      try { opener.postMessage({ type: 'draft-viewer-save-finishes', id, patch }, location.origin); } catch (e) { clearTimeout(wait); window.removeEventListener('message', hear); done(null); }
    });
  }

  async function saveToDrawing() {
    const drawing = drawingNow();
    const S = window.DraftSaveToDrawing;
    if (busy || !drawing || !S) return null;
    busy = true;
    try {
      const ch = drawingChanges();
      const res = S.apply(drawing, ch);
      const notes = (ch.also.length ? ` ${ch.also.join(' ')}` : '') + (res.notes.length ? ` Not saved: ${res.notes.join(' ')}` : '');
      if (!res.walls.length && !res.roofs.length && !res.records.length && !res.openingLook) { say(`Nothing to save into the drawing.${notes}`, !!notes); return null; }
      const st = V().state;
      const back = await toDrafter(S.patchOf(res));
      let next = res.drawing, where;
      if (back) {
        next = back.drawing || res.drawing;
        where = 'Saved into the drawing in ROUGH-DRAFTER (UNDO there takes it back; SAVE there to keep it).';
      } else {
        const file = { name: fileName(), mime: 'application/json', blob: blobOf(res.drawing) };
        if (!await V().writeOut(file)) { say('Not saved.'); return null; }
        where = `Saved into ${file.name}.`;
      }
      const cam = st.camera;
      V().loadDrawing(next, st.name);
      if (cam) { V().state.camera = cam; V().redraw(); }
      say(`${where}${notes}`, !!res.notes.length);
      document.body.dataset.savedToDrawing = String(res.walls.length);
      return res;
    } catch (e) {
      say(`Could not save into the drawing: ${e && e.message ? e.message : e}`, true);
      return null;
    } finally {
      busy = false;
    }
  }
  // SAVE .draft FILE on the bone's menu (jb, 7 Dec 2026: "leave that one and
  // also add one to the BONE menu down there for SAVE .draft FILE"). The
  // same save as the panel's, free like it: a customer's locked copy is
  // SAVE MY CHOICES (still locked); the drafter's own house is SAVE TO
  // DRAWING, and with nothing changed the drawing is saved as it is.
  // Answers { ok, text } for the menu to show.
  const canSaveFile = () => !!(lockedNow() || drawingNow());
  async function saveFile() {
    if (busy) return { ok: false, text: 'Saving already...' };
    say('');
    if (lockedNow()) { const f = await saveMine(); return { ok: !!f, text: $('extfin-said').textContent }; }
    const drawing = drawingNow();
    if (!drawing) return { ok: false, text: 'Open a house first.' };
    const S = window.DraftSaveToDrawing;
    const ch = S ? drawingChanges() : null;
    const res = S ? S.apply(drawing, ch) : null;
    if (res && (res.walls.length || res.roofs.length || res.records.length || res.openingLook)) {
      const r = await saveToDrawing();
      return { ok: !!r, text: $('extfin-said').textContent };
    }
    busy = true;
    try {
      const file = { name: fileName(), mime: 'application/json', blob: blobOf(drawing) };
      if (!await V().writeOut(file)) return { ok: false, text: 'Not saved.' };
      document.body.dataset.draftFileSaved = file.name;
      return { ok: true, text: `Saved ${file.name}.` };
    } catch (e) {
      return { ok: false, text: `Could not save: ${e && e.message ? e.message : e}` };
    } finally {
      busy = false;
    }
  }
  // EMAIL TO DRAFTER on the bone's menu (jb, 7 Dec 2026, "allow me to see
  // it too with the both locked or unlocked version"; 1 bone, photo-bones.js
  // takes it). A locked copy goes with the customer's choices in it, as the
  // panel's EMAIL TO DRAFTER sends it; the drafter's own house goes as a
  // .draft with the EXT FINISH changes saved into it (nothing changes here).
  function emailTo() {
    if (lockedNow()) return drafterOf(lockedNow()).email;
    const d = V().drafterNow ? V().drafterNow() : {};
    return String(d.email || '');
  }
  async function emailFile({ to, from, progress = () => {} }) {
    const B = window.DraftBackupEmail;
    if (!B) throw new Error('email is not available here');
    if (busy) throw new Error('busy saving');
    let obj;
    if (lockedNow()) {
      const drawn = String((viewOf && viewOf.drafter && viewOf.drafter.email) || '');
      obj = withChoices({ from, drafterEmail: to.toLowerCase() === drawn.toLowerCase() ? '' : to });
    } else {
      const drawing = drawingNow();
      if (!drawing) throw new Error('open a house first');
      const S = window.DraftSaveToDrawing;
      obj = S ? S.apply(drawing, drawingChanges()).drawing : drawing;
    }
    busy = true;
    try {
      await B.sendFile({ to, name: fileName(), blob: blobOf(obj), progress });
    } finally {
      busy = false;
    }
    document.body.dataset.emailedToDrafter = to;
    return true;
  }
  function showDrawingSave() {
    const box = $('extfin-drawing');
    if (!box) return;
    box.hidden = !drawingNow();
    $('extfin-todrawing').disabled = !looks.size;
  }

  // LEVEL / STRIPS: which parts a tap on this wall picks. The pick moves to
  // the part of the other kind over the same spot.
  function setLayer(layer) {
    if (!picked || !picked.plane) return;
    const pls = all ? [...new Set(family(picked).filter(p => p.plane).map(p => p.plane))] : [picked.plane];
    pls.forEach(pl => { if (layer === 'upright') modes.set(pl.key, 'upright'); else modes.delete(pl.key); });
    if (layerOf(picked) !== layer) {
      const fid = picked.fids[0];
      const p = layer === 'upright' ? uprightOf.get(fid) : pieceOf.get(fid);
      if (p) picked = p;
    }
    paint();
    V().redraw();
  }

  // ── PICKING ─────────────────────────────────────────────────────────────
  function pickAt(clientX, clientY, more) {
    const v = V(), st = v.state;
    const stage = $('stage'), r = stage.getBoundingClientRect();
    if (!st.camera || !r.height) return null;
    const hit = window.DraftViewerCamera.rayHit(st.camera, st.shown, clientX - (r.left + r.width / 2), clientY - (r.top + r.height / 2), r.height);
    const fid = hit && hit.face && hit.face.fid != null ? hit.face.fid : null;
    const cell = fid != null ? cellOf.get(fid) : null;
    const p = fid == null ? null : cell && modes.get(cell.pl.key) === 'upright' ? uprightOf.get(fid) : pieceOf.get(fid);
    select(p || null, more);
    return p || null;
  }

  // `more` (Shift, or + ADD on): a board adds to the boards picked, or comes
  // off them if it was one.
  function select(p, more) {
    if (more && p && picked && BOARD[p.cat] && p.cat === picked.cat && !all && boardMode !== 'same') {
      if (p === picked) { const next = boardsPicked().slice(1); picked = next.shift() || picked; extra = next.map(q => q.key); }
      else if (extra.includes(p.key)) extra = extra.filter(k => k !== p.key);
      else extra.push(p.key);
      paint();
      V().redraw();
      return;
    }
    picked = p;
    extra = [];
    if (!p || !BOARD[p.cat]) { boardMode = 'one'; addMode = false; }
    else if (boardMode === 'same') boardMode = 'one';
    if (p && p.cat !== 'wall' && p.cat !== 'roof') all = false;
    byDeck = false;
    paint();
    V().redraw();
  }

  // ── THE LIGHT ON THE PICKED PART ────────────────────────────────────────
  // Its outline: the edges of its faces that no other face of it shares,
  // plane by plane (a window's reveals are lit, not outlined).
  function outlineOf(shown, lit) {
    const groups = new Map();
    shown.forEach(f => {
      if (f.fid == null || !lit.has(f.fid) || f.pts.length < 3) return;
      const p = pieceOf.get(f.fid);
      const m = normalOf(f.pts);
      if (p && p.plane && Math.abs(m.y) > 0.3) return;
      if (p && p.plane) {
        const N = p.plane.n;
        if (Math.abs(m.x * N.x + m.z * N.z) < 0.9) return;
      }
      // By direction and depth: a skin is a box, its back is the same
      // shape a hair behind and must not cancel its front.
      const sg = (Math.abs(m.x) > 1e-3 ? m.x : Math.abs(m.y) > 1e-3 ? m.y : m.z) < 0 ? -1 : 1;
      const d = sg * dot(m, f.pts[0]);
      const key = `${Math.round(m.x * sg * 50)},${Math.round(m.y * sg * 50)},${Math.round(m.z * sg * 50)}|${Math.round(d * 48)}`;
      if (!groups.has(key)) groups.set(key, { n: m, faces: [] });
      groups.get(key).faces.push(f);
    });
    const segs = [];
    groups.forEach(({ n, faces }) => {
      let u = Math.abs(n.y) > 0.95 ? { x: 1, y: 0, z: 0 } : { x: -n.z, y: 0, z: n.x };
      const ul = Math.hypot(u.x, u.y, u.z) || 1;
      u = { x: u.x / ul, y: u.y / ul, z: u.z / ul };
      const w = { x: n.y * u.z - n.z * u.y, y: n.z * u.x - n.x * u.z, z: n.x * u.y - n.y * u.x };
      const lines = new Map();
      faces.forEach(f => f.pts.forEach((a, i) => {
        const b = f.pts[(i + 1) % f.pts.length];
        const sa = dot(a, u), ta = dot(a, w), sb = dot(b, u), tb = dot(b, w);
        const L = Math.hypot(sb - sa, tb - ta);
        if (!(L > 1e-4)) return;
        let th = Math.atan2(tb - ta, sb - sa);
        if (th < 0) th += Math.PI;
        if (th >= Math.PI - 1e-6) th = 0;
        const c = Math.cos(th), s = Math.sin(th);
        const off = -s * sa + c * ta;
        const key = `${Math.round(th * 200)}|${Math.round(off * 50)}`;
        let pa = c * sa + s * ta, pb = c * sb + s * tb, A = a, B = b;
        if (pa > pb) { [pa, pb] = [pb, pa]; [A, B] = [B, A]; }
        if (!lines.has(key)) lines.set(key, []);
        lines.get(key).push({ pa, pb, A, B });
      }));
      lines.forEach(list => {
        const cuts = [...new Set(list.flatMap(e => [e.pa, e.pb]))].sort((a, b) => a - b);
        for (let k = 0; k + 1 < cuts.length; k += 1) {
          const x0 = cuts[k], x1 = cuts[k + 1];
          if (!(x1 - x0 > 1e-4)) continue;
          const m = (x0 + x1) / 2;
          const on = list.filter(e => e.pa <= m && e.pb >= m);
          if (on.length !== 1) continue;
          const e = on[0], span = e.pb - e.pa;
          const P = t => { const r = (t - e.pa) / span; return { x: e.A.x + (e.B.x - e.A.x) * r, y: e.A.y + (e.B.y - e.A.y) * r, z: e.A.z + (e.B.z - e.A.z) * r }; };
          const last = segs[segs.length - 1];
          const p0 = P(x0), p1 = P(x1);
          if (last && last.k === e && Math.abs(last.t1 - x0) < 1e-6) { last.b = p1; last.t1 = x1; } else segs.push({ a: p0, b: p1, k: e, t1: x1 });
        }
      });
    });
    return segs.map(s => [s.a, s.b]);
  }

  // The customer's line as drawn on the house: across its wall at its
  // height, or up it at its distance, in the plane of the wall's face.
  function splitLineOf(s) {
    const pl = planes.get(s.plane);
    if (!pl) return null;
    const P = (t, y) => ({ x: pl.r.x * t + pl.n.x * pl.depth, y, z: pl.r.z * t + pl.n.z * pl.depth });
    const at = splitAt(s);
    return s.dir === 'v' ? [P(at, pl.lo), P(at, pl.hi)] : [P(pl.tlo, at), P(pl.thi, at)];
  }

  function toScreen(p) {
    const st = V().state, stage = $('stage');
    const H = stage.clientHeight, W = stage.clientWidth;
    const b = window.DraftViewerCamera.basis(st.camera);
    const focal = (H / 2) / Math.tan(st.camera.fov * Math.PI / 360);
    const q = b.toCamera(p);
    if (q.z < 0.1) return null;
    return { x: W / 2 + q.x / q.z * focal, y: H / 2 - q.y / q.z * focal };
  }

  let lineOnScreen = null;  // the active line as drawn: [{x,y},{x,y}], for dragging
  function drawHighlight() {
    const cv = $('extfin-hl');
    if (!cv) return;
    const st = V().state, stage = $('stage');
    const W = stage.clientWidth, H = stage.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    lineOnScreen = null;
    if (!picked || $('extfin').hidden || !st.camera) return;
    const lit = new Set(targets().flatMap(p => p.fids));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = 'rgba(240,180,41,0.14)';
    const shown = st.shown || [];
    shown.forEach(f => {
      if (f.fid == null || !lit.has(f.fid)) return;
      const q = f.pts.map(toScreen);
      if (q.some(p => !p)) return;
      g.beginPath();
      q.forEach((p, i) => { if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
      g.closePath();
      g.fill();
    });
    const litKey = [...lit].join(',');
    if (!outlineCache || outlineCache.shown !== shown || outlineCache.lit !== litKey) {
      outlineCache = { shown, lit: litKey, segs: outlineOf(shown, lit) };
    }
    g.strokeStyle = '#f0b429';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    outlineCache.segs.forEach(([a, b]) => {
      const p = toScreen(a), q = toScreen(b);
      if (!p || !q) return;
      g.moveTo(p.x, p.y); g.lineTo(q.x, q.y);
    });
    g.stroke();
    // The customer's line on the picked part, red and dashed, with its height.
    const s = activeSplit();
    if (!s) return;
    g.strokeStyle = '#d0342c';
    g.lineWidth = 3;
    g.setLineDash([10, 6]);
    let tag = null;
    const ln = splitLineOf(s);
    const p = ln && toScreen(ln[0]), q = ln && toScreen(ln[1]);
    if (p && q) {
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
      lineOnScreen = [p, q]; tag = s.dir === 'v' ? (p.y < q.y ? p : q) : p.x > q.x ? p : q;
    }
    g.setLineDash([]);
    if (tag) {
      const text = s.dir === 'v' ? `${showFt(s.d)} ↔ ${s.end === 'R' ? 'R' : 'L'}` : `${showFt(s.h)} ↕`;
      g.font = 'bold 15px system-ui, sans-serif';
      const tw = g.measureText(text).width;
      g.fillStyle = '#fff';
      g.strokeStyle = '#d0342c';
      g.lineWidth = 2;
      g.fillRect(tag.x + 8, tag.y - 13, tw + 12, 26);
      g.strokeRect(tag.x + 8, tag.y - 13, tw + 12, 26);
      g.fillStyle = '#d0342c';
      g.fillText(text, tag.x + 14, tag.y + 5);
    }
  }

  // ── THE PANEL ───────────────────────────────────────────────────────────
  function button(text, cls, onClick, title) {
    const b = document.createElement('button');
    b.type = 'button';
    if (cls) b.className = cls;
    b.textContent = text;
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  }

  // THE PANEL BOX, under the materials when the picked wall wears PANEL:
  // METAL / WOOD, GAP / BATTEN / SOLID, ROWS 2 3 4, SHIFT (◀ ▶ along,
  // ▼ ▲ up, an inch a tap), and for a GAP, LIGHTER / DARKER paint in it.
  const SHIFT_STEP_FT = 1 / 12;
  function paintPanelBox(fin) {
    const box = $('extfin-panel');
    if (!box) return;
    box.hidden = !fin;
    if (!fin) return;
    const q = panelParts(fin), set = panelSetOf(picked), W = WT();
    const seg = (id, list, now, pick) => {
      const el = $(id);
      el.textContent = '';
      list.forEach(([key, label, title]) => {
        const b = button(label, key === now ? 'on' : '', () => pick(key), title);
        b.dataset.value = String(key);
        el.appendChild(b);
      });
    };
    seg('extfin-panel-mat', [['pfm', 'PFM METAL', 'Pre-finished metal'], ['wood', 'WOOD', 'Wood boards']], q.mat, mat => {
      if (mat === q.mat) return;
      const list = coloursOfFinish(panelId(mat, q.joint));
      apply({ finish: panelId(mat, q.joint), colour: list.includes(nowColour(picked)) ? null : list[0] });
    });
    seg('extfin-panel-joint', [['gap', 'GAP', 'Panels with a small recess between'], ['batten', 'BATTEN', 'A 1x4 over each joint'],
      ['solid', 'SOLID', 'One flat piece, no breaks']], q.joint, joint => { if (joint !== q.joint) apply({ finish: panelId(q.mat, joint) }); });
    const layout = q.joint !== 'solid';
    $('extfin-panel-layout').hidden = !layout;
    if (!layout) return;
    const rows = W && W.panelRowsOf ? W.panelRowsOf(set) : 2;
    seg('extfin-panel-rows', [2, 3, 4].map(n => [n, String(n), `${n} rows a storey`]), rows, n => panelChange(() => ({ rows: n })));
    const sx = (Number(set.dx) || 0) * panelRightSign(picked), sy = Number(set.dy) || 0;
    $('extfin-panel-at').textContent = !sx && !sy ? 'Even ends, rows from the floor'
      : `Moved ${showFt(Math.abs(sx))} ${sx < 0 ? 'left' : 'right'} · ${showFt(Math.abs(sy))} ${sy < 0 ? 'down' : 'up'}`;
    $('extfin-panel-gaprow').hidden = q.joint !== 'gap';
    const shade = W && W.panelGapShadeOf ? W.panelGapShadeOf(set) : 0.6;
    $('extfin-panel-lighter').disabled = shade <= 0.1 + 1e-6;
    $('extfin-panel-darker').disabled = shade >= 0.9 - 1e-6;
  }

  function paint() {
    const panel = $('extfin');
    if (!panel || panel.hidden) { drawHighlight(); return; }
    const has = !!picked;
    $('extfin-hint').hidden = has;
    $('extfin-body').hidden = !has;
    $('extfin-undo').disabled = !undo.length;
    $('extfin-reset').disabled = !looks.size && !splits.length;
    showDrawingSave();
    if (has) {
      const fin = nowFinish(picked);
      $('extfin-name').textContent = picked.name;
      $('extfin-now').textContent = `Now: ${words(picked, fin, nowColour(picked), nowNo(picked))}`;
      const fam = family(picked);
      const one = $('extfin-one'), many = $('extfin-all');
      const deckBtn = $('extfin-deck');
      const deckSet = picked.cat === 'railing' && picked.deckId != null ? deckFamily(picked) : [];
      const deckOn = byDeck && deckSet.length > 0;
      const board = !!BOARD[picked.cat];
      one.classList.toggle('on', !all && !deckOn && (!board || boardMode !== 'same'));
      many.classList.toggle('on', all && !deckOn);
      // BOARDS: THIS ONE / THESE n, BOTH RAKES, ALL SAME, + ADD.
      const nPicked = boardsPicked().length;
      one.textContent = board ? (nPicked > 1 ? `THESE ${nPicked}` : 'THIS ONE') : 'THIS PIECE';
      const rakes = $('extfin-rakes'), same = $('extfin-same'), addB = $('extfin-add');
      if (rakes) {
        rakes.hidden = !board || !boardsPicked().some(rakeMate);
        rakes.classList.toggle('on', board && !all && boardMode === 'rakes');
        one.classList.toggle('on', !all && !deckOn && (!board || boardMode === 'one'));
      }
      if (same) {
        const sl = board ? sameLook(picked).length : 0;
        same.hidden = !board || sl < 2 || sl === fam.length;
        same.textContent = `ALL SAME (${sl})`;
        same.title = `Every ${BOARD[picked.cat] ? BOARD[picked.cat].toLowerCase() : ''} board in ${boardLabel(nowFinish(picked)).toLowerCase()} ${nowColour(picked)}`;
        same.classList.toggle('on', board && !all && boardMode === 'same');
      }
      if (addB) {
        addB.hidden = !board;
        addB.classList.toggle('on', board && addMode);
      }
      if (deckBtn) {
        deckBtn.hidden = !deckSet.length || deckSet.length === fam.length;
        deckBtn.textContent = `DECK ${picked.deckNo} RAILINGS (${deckSet.length})`;
        deckBtn.classList.toggle('on', deckOn);
      }
      many.textContent = picked.cat === 'wall' ? (nowNo(picked) ? `CHANGE FINISH ${nowNo(picked)} (${fam.length})` : `ALL ${finishLabel(fin)} (${fam.length})`)
        : picked.cat === 'roof' ? `WHOLE ROOF (${fam.length})` : picked.cat === 'door' ? `ALL DOORS (${fam.length})`
          : picked.cat === 'railing' ? `ALL RAILINGS (${fam.length})` : SPECIAL[picked.cat] ? `ALL DECKS (${fam.length})`
            : picked.cat === 'fascia' ? `ALL FASCIA (${fam.length})` : picked.cat === 'soffit' ? `ALL SOFFITS (${fam.length})` : 'ALL';
      $('extfin-seg').hidden = fam.length < 2;
      // LEVEL / STRIPS, SPLIT, IN FRONT: walls only.
      const box = $('extfin-split');
      if (box) {
        const wall = !!picked.plane;
        box.hidden = !wall;
        const up = wall && upright(picked);
        $('extfin-level').classList.toggle('on', wall && !up);
        $('extfin-strips').classList.toggle('on', up);
        const s = activeSplit();
        const add = $('extfin-split-add');
        add.hidden = !!s;
        add.textContent = up ? 'SPLIT AT DISTANCE' : 'SPLIT AT HEIGHT';
        add.title = up ? 'Cut this strip upright: a line a foot in, left and right each take their own finish'
          : 'Cut this wall level at a height: below and above each take their own finish';
        $('extfin-split-on').hidden = !s;
        $('extfin-split-down').textContent = up ? '◀' : '−';
        $('extfin-split-up').textContent = up ? '▶' : '+';
        $('extfin-split-down').title = up ? 'Left an inch' : 'Down an inch';
        $('extfin-split-up').title = up ? 'Right an inch' : 'Up an inch';
        if (s) {
          const input = $('extfin-split-at');
          if (document.activeElement !== input) input.value = showFt(valOf(s));
          $('extfin-split-head').textContent = `SPLIT · ${s.dir === 'v' ? 'DISTANCE' : 'HEIGHT'} ${fromWords(s).toUpperCase().replace('THE ', '')}`;
        } else {
          $('extfin-split-head').textContent = 'SPLIT';
        }
        const front = inFront(picked);
        $('extfin-order').hidden = front == null;
        $('extfin-fwd').disabled = front === true;
        $('extfin-back').disabled = front === false;
      }
      // FINISH NUMBERS: walls only. Tap one to put this part on it.
      const nos = $('extfin-nos');
      if (nos) {
        nos.textContent = '';
        const rows = picked.cat === 'wall' && nowNo(picked) ? numbersNow() : [];
        nos.hidden = !rows.length;
        $('extfin-nos-head').hidden = !rows.length;
        rows.forEach(r => {
          const b = button('', `fno${r.no === nowNo(picked) ? ' on' : ''}`, () => useNumber(r.no),
            `FINISH ${r.no}: ${finishLabel(r.finish).toLowerCase()} ${r.colour}${all ? ' (every part on this one\'s number)' : ''}`);
          b.dataset.finishNo = String(r.no);
          const dot = document.createElement('span');
          dot.className = 'fno-dot';
          dot.style.background = r.colour;
          const t = document.createElement('span');
          t.textContent = `FINISH ${r.no}`;
          const sub = document.createElement('small');
          sub.textContent = finishLabel(r.finish);
          b.append(dot, t, sub);
          nos.appendChild(b);
        });
      }
      // Materials: walls only.
      const mats = $('extfin-mats');
      mats.textContent = '';
      const special = !!SPECIAL[picked.cat];
      const boardCat = !!BOARD[picked.cat];
      $('extfin-mats-head').hidden = picked.cat !== 'wall' && !special && !boardCat;
      $('extfin-mats-head').textContent = picked.cat === 'railing' ? 'TYPE' : picked.cat === 'decktop' ? 'SURFACE' : 'MATERIAL';
      mats.hidden = picked.cat !== 'wall' && !special && !boardCat;
      mats.classList.toggle('boards', boardCat);
      if (boardCat) {
        // PFM first and big; the rest (barely ever) under MORE.
        const others = BOARD_MATS[picked.cat].slice(1);
        const showOthers = moreMats || others.includes(fin);
        BOARD_MATS[picked.cat].forEach((id, k) => {
          if (k > 0 && !showOthers) return;
          const label = id === 'pfm' ? (picked.cat === 'soffit' ? 'PFM VENTED' : 'PFM METAL') : boardLabel(id);
          const b = button(label, `mat${id === fin ? ' on' : ''}${k === 0 ? ' main' : ''}`, () => {
            if (id === fin) return;
            const list = boardColours(id);
            apply({ finish: id, colour: list.includes(nowColour(picked)) ? null : list[0] });
          }, id === 'pfm' ? 'Pre-finished metal: the usual' : `${label}: change to ${label.toLowerCase()}`);
          b.dataset.material = id;
          b.style.background = BOARD_TILE[id] || '#d4d7da';
          mats.appendChild(b);
        });
        if (!showOthers || moreMats) {
          const m = button(showOthers ? 'LESS' : 'MORE ▾', 'mat more', () => { moreMats = !showOthers; paint(); },
            showOthers ? 'Hide the other materials' : 'Wood, fibre cement, stucco');
          m.dataset.material = 'more';
          mats.appendChild(m);
        }
      }
      if (special) {
        (picked.cat === 'railing' && picked.finish0 === 'solid' ? RAIL_SOLID : specialMats(picked.cat)).forEach(m => {
          const b = button(m.label, `mat${m.id === fin ? ' on' : ''}`, () => {
            if (picked.cat === 'railing') { apply({ finish: m.id }); return; }
            const list = specialColours(picked.cat, m.id);
            apply({ finish: m.id, colour: list.includes(nowColour(picked)) ? null : list[0] });
          }, `${m.label}: change to ${m.label.toLowerCase()}`);
          b.dataset.material = m.id;
          b.style.background = SPECIAL_TILE[m.id] || '#8a8f94';
          mats.appendChild(b);
        });
      }
      if (picked.cat === 'wall') {
        MATERIALS.forEach(m => {
          const on = m.id === fin || (m.family && m.family.includes(fin));
          const b = button(m.label, `mat${on ? ' on' : ''}`, () => {
            if (on) return;
            const keep = m.colours.includes(nowColour(picked));
            apply({ finish: m.id, colour: keep ? null : m.colours[0] });
          }, `${m.label}: change to ${m.label.toLowerCase()}`);
          b.dataset.material = m.id;
          b.style.background = TILE[m.id];
          mats.appendChild(b);
        });
      }
      const sw = $('extfin-colours');
      sw.textContent = '';
      paintPanelBox(picked.cat === 'wall' && isPanel(fin) ? fin : null);
      const list = picked.cat === 'wall' ? coloursOfFinish(fin)
        : SPECIAL[picked.cat] ? specialColours(picked.cat, fin) : BOARD[picked.cat] ? boardColours(fin) : COLOURS[picked.cat] || TRIM;
      const now = nowColour(picked);
      list.forEach(c => {
        const b = button('', `sw${c === now ? ' on' : ''}`, () => apply({ colour: c }), c);
        b.style.background = c;
        b.dataset.colour = c;
        b.setAttribute('aria-label', c);
        sw.appendChild(b);
      });
    }
    drawHighlight();
  }

  function open(show) {
    const panel = $('extfin');
    const want = show == null ? panel.hidden : show;
    if (want) V().closeOthers('extfin');
    panel.hidden = !want;
    $('extfin-open').classList.toggle('lit', want);
    document.body.dataset.extfin = want ? '1' : '';
    paint();
    V().redraw();
  }

  function wire() {
    $('extfin-open').addEventListener('click', () => open());
    $('extfin-close').addEventListener('click', () => open(false));
    $('extfin-one').addEventListener('click', () => { all = false; byDeck = false; boardMode = 'one'; paint(); });
    $('extfin-all').addEventListener('click', () => { all = true; byDeck = false; paint(); });
    if ($('extfin-rakes')) $('extfin-rakes').addEventListener('click', () => { all = false; byDeck = false; boardMode = 'rakes'; paint(); });
    if ($('extfin-same')) $('extfin-same').addEventListener('click', () => { all = false; byDeck = false; boardMode = 'same'; paint(); });
    if ($('extfin-add')) $('extfin-add').addEventListener('click', () => { addMode = !addMode; paint(); });
    if ($('extfin-deck')) $('extfin-deck').addEventListener('click', () => { all = false; byDeck = true; paint(); });
    $('extfin-undo').addEventListener('click', undoOne);
    if ($('extfin-panel')) {
      const W = () => WT();
      const along = k => panelChange((set, p) => ({ dx: (Number(set.dx) || 0) + k * panelRightSign(p) * SHIFT_STEP_FT }));
      const up = k => panelChange(set => ({ dy: (Number(set.dy) || 0) + k * SHIFT_STEP_FT }));
      $('extfin-panel-left').addEventListener('click', () => along(-1));
      $('extfin-panel-right').addEventListener('click', () => along(1));
      $('extfin-panel-down').addEventListener('click', () => up(-1));
      $('extfin-panel-up').addEventListener('click', () => up(1));
      $('extfin-panel-centre').addEventListener('click', () => panelChange(() => ({ dx: 0, dy: 0 })));
      const shadeBy = k => panelChange(set => ({ gap: Math.round(((W() && W().panelGapShadeOf ? W().panelGapShadeOf(set) : 0.6) + k) * 100) / 100 }));
      $('extfin-panel-lighter').addEventListener('click', () => shadeBy(-0.1));
      $('extfin-panel-darker').addEventListener('click', () => shadeBy(0.1));
    }
    $('extfin-reset').addEventListener('click', resetAll);
    if ($('extfin-split')) {
      $('extfin-split-add').addEventListener('click', addSplit);
      $('extfin-split-del').addEventListener('click', removeSplit);
      $('extfin-split-down').addEventListener('click', () => nudge(-1));
      $('extfin-split-up').addEventListener('click', () => nudge(1));
      $('extfin-level').addEventListener('click', () => setLayer('level'));
      $('extfin-strips').addEventListener('click', () => setLayer('upright'));
      $('extfin-fwd').addEventListener('click', () => order(true));
      $('extfin-back').addEventListener('click', () => order(false));
      const input = $('extfin-split-at');
      const take = () => { if (!typedHeight(input.value)) paint(); };
      input.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') { take(); input.blur(); }
        if (e.key === 'Escape') { input.blur(); paint(); }
      });
      input.addEventListener('change', take);
    }
    // A TAP on the house picks (a drag still turns it).
    const stage = $('stage');
    let down = null;
    // A press on the red line drags it (and not the house).
    let dragging = null;
    stage.addEventListener('pointerdown', e => {
      if ($('extfin').hidden || !lineOnScreen || (e.target.closest && e.target.closest('.panel'))) return;
      const s = activeSplit();
      if (!s) return;
      const r = stage.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const [a, b] = lineOnScreen;
      const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L2));
      const gap = Math.hypot(a.x + dx * t - x, a.y + dy * t - y);
      if (gap > (e.pointerType === 'touch' ? 22 : 12)) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      down = null;
      // Feet along the line's way (up the wall, or to its right) for each
      // pixel the pointer goes that way on the screen, where it was pressed.
      const pl = planes.get(s.plane);
      const ln = splitLineOf(s);
      const mid = ln ? { x: (ln[0].x + ln[1].x) / 2, y: (ln[0].y + ln[1].y) / 2, z: (ln[0].z + ln[1].z) / 2 } : null;
      const v = s.dir === 'v';
      const p0 = mid && toScreen(mid);
      const p1 = mid && toScreen(v ? { x: mid.x + pl.r.x, y: mid.y, z: mid.z + pl.r.z } : { ...mid, y: mid.y + 1 });
      if (!pl || !p0 || !p1) return;
      const dir = { x: p1.x - p0.x, y: p1.y - p0.y };
      const D2 = dir.x * dir.x + dir.y * dir.y;
      if (!(D2 > 0.25)) return;
      remember();
      dragging = { id: e.pointerId, x0: e.clientX, y0: e.clientY, v0: valOf(s), dir, L2: D2, sign: v && s.end === 'R' ? -1 : 1, moved: false };
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    }, true);
    window.addEventListener('pointermove', e => {
      if (!dragging || e.pointerId !== dragging.id) return;
      const ft = ((e.clientX - dragging.x0) * dragging.dir.x + (e.clientY - dragging.y0) * dragging.dir.y) / dragging.L2;
      if (moveSplit(dragging.v0 + dragging.sign * ft, { quiet: true })) dragging.moved = true;
    });
    const endDrag = e => {
      if (!dragging || e.pointerId !== dragging.id) return;
      if (!dragging.moved) undo.pop();
      dragging = null;
      paint();
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    stage.addEventListener('pointerdown', e => {
      down = $('extfin').hidden || (e.target.closest && e.target.closest('.panel, #pad, #pad-tab, #bone-foot, #walk-pad')) ? null
        : { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
    });
    stage.addEventListener('pointerup', e => {
      const d = down;
      down = null;
      if (!d || d.id !== e.pointerId || Date.now() - d.t > 600 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
      pickAt(e.clientX, e.clientY, e.shiftKey || addMode);
    });
    window.addEventListener('draft-viewer-loaded', () => {
      build();
      V().useFaces();
      say('');
      if ($('extfin-send')) showSend(false);
      showMine();
      showDrawingSave();
      readDrafter();
      paint();
    });
    if ($('extfin-todrawing')) $('extfin-todrawing').addEventListener('click', saveToDrawing);
    if ($('extfin-mine')) {
      $('extfin-save').addEventListener('click', saveMine);
      $('extfin-email').addEventListener('click', () => showSend($('extfin-send').hidden));
      $('extfin-send-back').addEventListener('click', () => { showSend(false); say(''); });
      $('extfin-send-go').addEventListener('click', sendMine);
      ['extfin-to', 'extfin-from'].forEach(id => $(id).addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') sendMine();
      }));
    }
    window.addEventListener('draft-viewer-drawn', drawHighlight);
    window.addEventListener('resize', drawHighlight);
  }

  wire();
  window.DraftViewerExtFinish = Object.freeze({
    open, pickAt, select: (id, more) => select(pieces[id] || null, more), apply,
    setBoardMode: m => { boardMode = ['one', 'rakes', 'same'].includes(m) ? m : 'one'; all = false; byDeck = false; paint(); },
    targets: () => targets().map(p => p.id), undo: undoOne, reset: resetAll, edits, changes,
    choices, restoreChoices,
    split: addSplit, unsplit: removeSplit, moveSplit: h => moveSplit(h), splitHeight: () => { const s = activeSplit(); return s ? valOf(s) : null; },
    splitEnd: () => { const s = activeSplit(); return s && s.dir === 'v' ? s.end : null; },
    layer: l => setLayer(l), forward: () => order(true), back: () => order(false), inFront: () => (picked ? inFront(picked) : null),
    saveMine, sendMine, drafter: () => drafterOf(lockedNow()),
    saveToDrawing, drawingChanges, saveFile, canSaveFile, emailFile, emailTo,
    setAll: on => { all = !!on; byDeck = false; paint(); },
    setDeck: on => { byDeck = !!on; if (on) all = false; paint(); },
    useNumber, numbers: () => numbersNow(),
    pieces: () => pieces.map(p => ({ id: p.id, cat: p.cat, name: p.name, faces: p.fids.length, fids: p.fids.slice(), finish: nowFinish(p), colour: nowColour(p),
      ...(nowNo(p) ? { no: nowNo(p) } : {}),
      ...(p.deckId != null ? { deckId: p.deckId, deckNo: p.deckNo } : {}),
      ...(p.board ? { board: { ...p.board } } : {}),
      ...(p.plane ? { layer: layerOf(p), lo: p.region.y0, hi: p.region.y1, t0: p.region.t0, t1: p.region.t1, floor: p.plane.floor, tlo: p.plane.tlo, thi: p.plane.thi } : {}) })),
    outline: () => (outlineCache ? outlineCache.segs.map(sg => sg.map(q => ({ x: q.x, y: q.y, z: q.z }))) : []),
    // The red line where it is on the stage, in page pixels (for tests).
    splitLineOnScreen: () => {
      if (!lineOnScreen) return null;
      const r = $('stage').getBoundingClientRect();
      return lineOnScreen.map(q => ({ x: q.x + r.left, y: q.y + r.top }));
    },
    picked: () => (picked ? picked.id : null),
    MATERIALS, COLOURS,
  });
})();
