// THE TOOL KEYS' FACES (Movie, 27 Oct): "on the BUILD buttons can you draw
// little icons for each. do the best you can and i will refine later.. also
// for the DRAFTING keys. don't put text in the box except the letter, just an
// icon and command letter, and when the user scolls over the tool name should
// be first 'WALL - press W to draw a wall.' something like that to explain the
// KEY, and what it does".
//
// ONE SMALL DRAWING PER TOOL, line work on a 24 grid in currentColor, so a key
// takes the skin's ink and the accent when armed exactly as its letter does.
// `does` is the rest of the tooltip's sentence, said the same way whether the
// tool has a letter or not.
//
// No DOM, no page state: the column asks for a face and a sentence and builds
// the key itself.
if (!window.DraftToolIcons) {
(() => {
  const ICONS = Object.freeze({
    select: '<path d="M6 3v15l4-4 3 7 2.4-1-3-6.8H18z" />',
    extend: '<path d="M3 12h11" /><path d="M14 12h5" stroke-dasharray="1.6 1.8" />'
      + '<path d="M16 9l3 3-3 3" /><path d="M21 4v16" />',
    copy: '<rect x="4" y="4" width="11" height="11" rx="1" />'
      + '<rect x="9" y="9" width="11" height="11" rx="1" />',
    trim: '<path d="M14 3v18" /><path d="M3 12h11" /><path d="M14 12h7" stroke-dasharray="1.6 1.8" />'
      + '<path d="M17 7l3 3m0-3l-3 3" />',
    move: '<path d="M12 3v18M3 12h18" /><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />',
    stretch: '<path d="M4 8h9v12H4z" stroke-dasharray="2 1.6" /><path d="M4 8h9" />'
      + '<path d="M13 14h7" /><path d="M17 11l3 3-3 3" />',
    line: '<path d="M5 19L19 5" /><circle cx="5" cy="19" r="1.8" /><circle cx="19" cy="5" r="1.8" />',
    shape: '<path d="M12 3l8 6-3 11H7L4 9z" />',
    dimension: '<path d="M4 6v12M20 6v12" /><path d="M4 12h16" />'
      + '<path d="M6.5 14.5l-3-5M22.5 14.5l-3-5" />',
    annotation: '<path d="M4 20l6-6" /><path d="M4 20l1-3.4L7.4 19z" />'
      + '<path d="M11 6h9M11 10h9M11 14h6" />',
    roomtag: '<rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10.5h10M7 14h6" />',
    cut: '<path d="M12 2v20" stroke-dasharray="3 2" /><circle cx="12" cy="12" r="4" />'
      + '<path d="M12 8v8" /><path d="M16 12l3-2v4z" />',
    assembly: '<rect x="4" y="4" width="7" height="7" /><rect x="13" y="4" width="7" height="7" />'
      + '<rect x="4" y="13" width="16" height="7" /><path d="M2 2h20v20H2z" stroke-dasharray="2 1.6" />',
    offset: '<path d="M4 18L18 4" /><path d="M8 21L21 8" stroke-dasharray="2 1.6" />',
    mirror: '<path d="M12 3v18" stroke-dasharray="2 1.6" /><path d="M9 7L4 12l5 5z" /><path d="M15 7l5 5-5 5z" />',
    rotate: '<path d="M19 12a7 7 0 1 1-2-4.9" /><path d="M19 3v4.5h-4.5" /><circle cx="12" cy="12" r="1.2" />',
    fillet: '<path d="M4 20V11a7 7 0 0 1 7-7h9" /><path d="M4 7V4h3" stroke-dasharray="1.6 1.6" />',
    array: '<rect x="3" y="3" width="6" height="6" /><rect x="15" y="3" width="6" height="6" />'
      + '<rect x="3" y="15" width="6" height="6" /><rect x="15" y="15" width="6" height="6" />',
    wall: '<path d="M3 8h18M3 16h18" /><path d="M5 16l8-8M11 16l8-8M17 16l4-4M3 12l4-4" stroke-width="1" />',
    fenestration: '<path d="M2 18h6M20 18h2" /><path d="M8 18V6" /><path d="M8 6a12 12 0 0 1 12 12" stroke-dasharray="2 1.6" />',
    floor: '<path d="M3 17l5-10h13l-5 10z" /><path d="M7.5 17l5-10M12 17l5-10" stroke-width="1" />',
    roof: '<path d="M2 18L12 6l10 12z" /><path d="M12 6v12" stroke-width="1" />',
    dormer: '<path d="M2 20L12 4l10 16z" /><path d="M9 20v-5l3-3 3 3v5" />',
    column: '<rect x="6" y="6" width="12" height="12" /><path d="M6 6l12 12M18 6L6 18" />',
    beam: '<rect x="2" y="9" width="4" height="6" /><rect x="18" y="9" width="4" height="6" />'
      + '<path d="M6 12h12" stroke-dasharray="3 1.8" />',
    stair: '<path d="M3 21h5v-5h4v-5h4V6h5" /><path d="M3 21V16" stroke-width="1" />',
    fixture: '<rect x="7" y="3" width="10" height="5" rx="1" /><ellipse cx="12" cy="14.5" rx="5" ry="6.5" />',
    // RAILING (jb, 30 Nov 2026): two posts, the top and bottom rails, the
    // balusters between.
    railing: '<path d="M3 21V5M21 21V5" stroke-width="2.2" /><path d="M3 7h18M3 17h18" />'
      + '<path d="M7 7v10M11 7v10M15 7v10M18.5 7v10" stroke-width="1" />',
    // DECK STAIR (jb, 30 Nov 2026): the deck's edge at the top, three steps
    // down, and the pad on the ground.
    deckstair: '<path d="M2 6h6v4h4v4h4v4h3" /><path d="M14 21h8" stroke-width="2.4" />',
    // WINDOW WELL (jb, 2 Dec 2026): the foundation wall with its window, the
    // three-sided well out from it, and the rock in the bottom.
    windowwell: '<path d="M4 3v18" stroke-width="2.6" /><path d="M4 9h3v6H4" stroke-width="1" />'
      + '<path d="M4 6h15v12H4" /><path d="M8 16h1M12 15h1M15 16h1M10 17h1" stroke-width="1.6" />',
    // SIGN (jb, 17 Dec 2026): the letters A B standing on a wall's face.
    sign: '<path d="M3 20h18" stroke-width="2.6" /><path d="M4 16l3-10 3 10M5.2 12.5h3.6" />'
      + '<path d="M13 6v10h4a2.5 2.5 0 0 0 0-5h-4M13 11V6h3.5a2.5 2.5 0 0 1 0 5" />',
    // ELEVATOR (jb, 17 Dec 2026): the shaft in plan, crossed, its door gap.
    elevator: '<path d="M5 4h14v16h-5M10 20H5V4" /><path d="M5 4l14 16M19 4L5 20" stroke-width="1.2" />',
    // ROOF VENT (jb, 12 Dec 2026): the ridge dashed across, a square vent
    // each side of it.
    roofvent: '<path d="M2 12h20" stroke-dasharray="3 2" stroke-width="1.4" /><path d="M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z" />',
    // ROOF DRAIN (jb, 2 Jan 2027): the round drain, arrows in to it.
    roofdrain: '<circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="1.4" />'
      + '<path d="M2 12h4M22 12h-4M12 2v4M12 22v-4" stroke-width="1.6" />',
    // SCUPPER: the roof's edge wall, the opening through it, an arrow out.
    roofscupper: '<path d="M3 15h6v4H3M21 15h-6v4h6" /><path d="M12 4v17M9 18l3 3 3-3" stroke-width="1.6" />',
    // SITE PLAN (jb, 9 Nov: "make it look like a site plan"): the lot line
    // dot-dashed the way the plan draws it, the house footprint inside with
    // its gable, and a north arrow in the corner.
    // DETAIL SNAPSHOT (jb, 20 Nov 2026: "make it camera" -- "a square with a
    // circle in the middle").
    snapshot: '<rect x="4" y="4" width="16" height="16" /><circle cx="12" cy="12" r="4.5" />',
    // CEILING (jb, 29 Nov 2026: "FLAT, TRAYS, VAULTS"): the ceiling line
    // over two walls, stepping up into a tray in the middle.
    ceiling: '<path d="M2 10h5V5h10v5h5" /><path d="M4 10v10M20 10v10" stroke-width="1" />',
    tray: '<path d="M2 10h5V5h10v5h5" /><path d="M4 10v10M20 10v10" stroke-width="1" />',
    vault: '<path d="M2 12l10-7 10 7" /><path d="M4 12v8M20 12v8" stroke-width="1" />',
    flat: '<path d="M2 7h20" /><path d="M4 7v13M20 7v13" stroke-width="1" />',
    // RIGID INSULATION (jb, 22 Dec 2026), on a SECTION: boards drawn as the
    // section draws them, an X in each. RIGID is the stack; the three choices
    // show where it goes -- under the slab, a wing off the footing, up the wall.
    rigid: '<path d="M3 8h18v4H3zM3 12h18v4H3z" /><path d="M3 8l18 4M3 12l18-4M3 12l18 4M3 16l18-4" stroke-width="0.8" />',
    rigidunderslab: '<path d="M2 7h20" stroke-width="2.4" /><path d="M7 10h10v3H7z" /><path d="M7 10l10 3M7 13l10-3" stroke-width="0.8" />'
      + '<path d="M3 7v13M21 7v13" stroke-width="1" />',
    rigidfooting: '<path d="M5 3v12M9 3v12" stroke-width="1" /><path d="M3 15h8v3H3z" />'
      + '<path d="M11 15l10 2v3l-10-2z" /><path d="M11 15l10 5M11 18l10-1" stroke-width="0.8" />',
    rigidwall: '<path d="M8 3v17M13 3v17" stroke-width="1" /><path d="M13 3h3v17h-3z" /><path d="M13 3l3 17M16 3l-3 17" stroke-width="0.8" />'
      + '<path d="M2 9h6" stroke-width="1" stroke-dasharray="1.5 1.5" />',
    siteplan: '<path d="M3 4h18v16H3z" stroke-dasharray="3 1.4 0.8 1.4" />'
      + '<path d="M7 17v-6l4-3 4 3v6z" /><path d="M7 11h8" stroke-width="1" />'
      + '<path d="M18 11V6.5" stroke-width="1.2" /><path d="M16.6 8.2L18 6.3l1.4 1.9" stroke-width="1.2" />',
  });

  // THE REST OF THE TOOLTIP: "WALL — press W to draw a wall."
  const DOES = Object.freeze({
    select: 'pick items',
    extend: 'run a line or wall on to the next one',
    copy: 'copy what is picked',
    trim: 'cut a line or wall back to the one it crosses',
    move: 'move what is picked',
    stretch: 'stretch what a box crosses',
    line: 'draw a line',
    shape: 'draw a filled shape',
    dimension: 'dimension',
    annotation: 'write a note',
    roomtag: 'place a room tag',
    cut: 'cut a section',
    assembly: 'make the picked items one assembly',
    offset: 'copy a line, wall or shape a set distance over',
    mirror: 'mirror what is picked across a line',
    rotate: 'turn what is picked about a base point',
    fillet: 'join two lines or walls at a corner, square or rounded',
    array: 'make copies of what is picked in a row or a grid',
    snapshot: 'box part of an elevation or section and take its lines for a detail',
    wall: 'draw a wall',
    fenestration: 'place a door or window',
    floor: 'draw a floor',
    roof: 'draw a roof',
    dormer: 'add a dormer',
    column: 'place a column',
    beam: 'place a beam',
    stair: 'place a stair',
    fixture: 'place a fixture',
    railing: 'draw a deck or stair railing',
    deckstair: 'put a stair down off a deck edge, with its concrete pad',
    windowwell: 'put a window well outside a basement window',
    roofvent: 'click a ridge on the ROOF plan to lay 1 ft roof vents along both sides of it',
    roofdrain: 'click a low roof on the ROOF plan to put a drain on it, with arrows showing the slope in to it',
    roofscupper: 'click by a roof edge on the ROOF plan to put a scupper through the wall there',
    sign: 'put raised 3D lettering on a wall -- a store name or a house number',
    elevator: 'place an elevator shaft through the floors -- its sizes, door and pit in OBJ / PROP',
    siteplan: 'size the lot, draw it, or bring a site plan in',
    ceiling: 'draw trays, vaults and bulkheads on the CEILING plan',
    rigid: 'add rigid insulation to the foundation on a SECTION -- under the slab, off the footing, or up the wall',
    rigidunderslab: 'boards under the basement slab, with a 4 ft gap at the walls when the footing needs the house\'s heat',
    rigidfooting: 'boards off the footing, 4 ft out and sloped so water runs away',
    rigidwall: 'boards up the outside of the foundation wall',
    outline: 'trace the house outline',
  });

  const svg = id => (ICONS[id]
    ? `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" `
      + `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[id]}</svg>`
    : '');

  // "WALL — press W to draw a wall." / "ROOM TAG — place a room tag."
  const title = (name, key, id) => {
    const does = DOES[id] || '';
    const head = String(name).toUpperCase();
    if (!does) return head;
    return key ? `${head} — press ${key} to ${does}.`
      : `${head} — ${does.charAt(0).toUpperCase()}${does.slice(1)}.`;
  };

  window.DraftToolIcons = Object.freeze({ ICONS, DOES, svg, title });
})();
}
