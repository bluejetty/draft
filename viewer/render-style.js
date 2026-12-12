// RENDERING STYLE -- how the 3D house is drawn (jb, 5 Dec 2026: "on the 3D
// can we have a couple more options for RENDERING STYLE. first can we try
// like black lines, and then can we try 'freehand' illustrated lines").
//
//   COLOUR       the house as it always was: finish colours, shading, grey
//                edges (EDGES and TEXTURES as set).
//   BLACK LINES  a clean line drawing: white faces, black edges with hidden
//                lines removed, a heavier outline round the house.
//   FREEHAND     an illustrator's sketch: paper, a light pencil tone on the
//                shady sides, and every edge drawn by hand -- a little wobble,
//                a little bow, running past its corners.
//
// Both painters read the same table: paint-canvas.js draws all three;
// paint-webgl.js draws COLOUR and BLACK LINES, and FREEHAND always goes
// through the plain painter (viewer.js choosePainter), since the strokes are
// drawn on the picture, not in 3D. TAKE PHOTO follows the style chosen.
(function () {
  'use strict';
  if (window.DraftRenderStyle) return;

  const KEY = 'draft-viewer-style';

  const STYLES = Object.freeze({
    // `bg`: the BACKGROUND a style starts on (jb, 6 Dec 2026: "can we make
    // Cartoon, Realistic, Color and Artist - Hopper to have the SCENE BG by
    // default", "for the WHITE MODEL can the default background be
    // 'Slate'"). A background picked by hand is kept for that style.
    colour: Object.freeze({ id: 'colour', label: 'COLOUR', bg: 'scene' }),
    lines: Object.freeze({
      id: 'lines', label: 'BLACK LINES',
      background: '#ffffff',
      fill: [255, 255, 255],     // every face white ...
      glass: [236, 242, 247],    // ... the glass a breath of blue, still see-through
      shade: 0,                  // no shading at all
      texture: 0.45,             // laps, joints and shingles as light grey lines
      ink: [0, 0, 0],
      inkAlpha: 1,
      outline: true,             // the house's outline drawn heavier
      edges: true,               // edges always drawn, whatever EDGES says
    }),
    freehand: Object.freeze({
      id: 'freehand', label: 'FREEHAND', bg: 'lightgrey',   // jb, 6 Dec 2026: "for the illustrated one can the default background be the light grey"
      background: '#fbf8f1',
      fill: [251, 248, 241],     // the paper
      glass: [222, 233, 240],
      shade: 0.2,                // a pencil tone on the faces turned from the light
      texture: 0.35,
      ink: [38, 38, 44],         // soft graphite black
      inkAlpha: 0.88,
      outline: false,
      edges: true,
      freehand: true,
      plainOnly: true,           // strokes are drawn on the picture: plain painter
    }),
    // jb, 5 Dec 2026: "can we do different artist styles.. try vangough
    // style and then monet style". Painted in brush strokes over the
    // house's own colours (paint-brush.js).
    vangogh: Object.freeze({
      id: 'vangogh', label: 'VAN GOGH', artist: true, scene: true,
      background: '#2c4590',
      brush: 'vangogh',
      ink: [22, 30, 72],         // dark blue outlines, drawn by hand
      inkAlpha: 0.75,
      edges: true,
      freehand: true,
      plainOnly: true,
    }),
    monet: Object.freeze({
      id: 'monet', label: 'MONET', artist: true, scene: true,
      background: '#c9d4e4',
      brush: 'monet',
      edges: false,              // no lines at all: soft dabs of colour
      plainOnly: true,
    }),
    // jb, 5 Dec 2026: "one that looks like a solid white 3d printed thing
    // (no outlines) ... realistic like plastic ... like its a little 3D
    // model (textured siding or other surfaces may be good)".
    model: Object.freeze({
      id: 'model', label: 'WHITE MODEL', bg: 'slate',
      background: '#d5dbe2',
      fill: [248, 247, 243],     // white print plastic
      glass: [150, 160, 172],     // windows read as dark recesses
      ambient: 0.5,
      studio: true,              // lamp over the viewer's shoulder             // lit like a model on a table
      texture: 0.4,              // siding, shingles and joints as relief
      shine: 0.22, sheen: 0.06,  // the plastic's highlight
      ao: true,                  // soft shadow in the corners
      edges: false,
      plainOnly: true,
    }),
    // CLAY (jb, 6 Dec 2026: "can we make a 3D rendering style that looks
    // like this one", a picture of a matte architect's study model; jb named
    // it "CLAY"). Not WHITE MODEL's shiny plastic: dull card-and-clay off
    // white, every edge in crisp dark ink with a firmer line round the
    // house, a high soft light from the front left
    // casting a gentle shadow on the ground, soft shade in the corners, and
    // pale grey glass. To rename it, change `label` here (and the button
    // text in viewer/index.html); the id 'clay' is what gets saved.
    clay: Object.freeze({
      id: 'clay', label: 'CLAY', bg: 'white',
      background: '#ffffff',
      fill: [236, 234, 229],     // matte off-white card
      glass: [218, 224, 228],    // pale glass, a breath of grey-blue ...
      glassShow: 0.85,           // ... nearly solid: the rooms behind only just show
      ambient: 0.62,             // gentle light: the shady sides only a little darker
      shadows: true,             // a soft shadow cast on the ground ...
      sun: [-0.66, 0.6, -0.42],   // ... from a high light over the front left
      shadeTint: [1, 1, 1.02],   // shadow as soft as a shady side (ambient)
      texture: 0.22,             // siding and shingles a faint relief
      ao: true,                  // soft shade in the corners
      ink: [52, 52, 56],         // crisp dark grey edges
      inkAlpha: 0.9,
      outline: true,             // a firmer line round the house
      edges: true,
      plainOnly: true,
    }),
    // ANTIQUE DRAFT (jb, 6 Dec 2026: "for 3D can we do an ANTIQUE DRAFT
    // ... maybe the background can be PNG or the same as the paper in the
    // ANTIQUE part"): the house drawn as an old hand drafting, in the same
    // brown-black ink as the REAL ESTATE PLAN's ANTIQUE sheet
    // (sheet-styles.js), with ruled lines that run a little past their
    // corners, a light pen hatching on the sides turned from the light and
    // no colour at all. `inkOnly`: the picture is only ink -- what is behind
    // (ANTIQUE PAPER, TRANSPARENT, any BACKGROUND) shows through every face,
    // so the paper's stains run under the house as on a real sheet, and a
    // TRANSPARENT photo is ink on nothing, to lay on any paper.
    antique: Object.freeze({
      id: 'antique', label: 'ANTIQUE DRAFT', bg: 'paper',
      background: '#ebdfc4',
      fill: [235, 223, 196],     // the paper's own colour: ink is measured off it
      glass: [229, 216, 188],    // glass a breath darker: the panes just read
      shade: 0,                  // no tone: shade is drawn as hatching ...
      studio: true,              // ... lit from over the drafter's left shoulder, so the far side is the hatched one
      hatch: Object.freeze({ gap: 6, light: 0.5, cross: 0, ink: 0.42 }),   // cross: crossed below this light (0: never)
      texture: 0.32,             // siding laps and shingles as faint pen lines
      ink: [74, 51, 34],         // the ANTIQUE sheet's ink, #4a3322
      inkAlpha: 0.95,
      outline: true,             // a firmer line round the house
      edges: true,
      freehand: true,            // ruled by hand: runs past the corners ...
      wobble: 0.25,              // ... but only a breath of wobble
      inkOnly: true,
      plainOnly: true,
    }),
    // SANDCASTLE (jb, 6 Dec 2026: "can we make one SANDCASTLE that looks
    // like a sandcastle on the beech - we won't have windows it will just be
    // sand", "give it a sand shore water background", with his photos):
    // the whole house in packed golden sand, the windows carved in as
    // darker hollows, warm sun and soft shade, on a beach with surf and sea
    // behind (backdrop.js paintBeach) under a bright blue sky.
    sand: Object.freeze({
      id: 'sand', label: 'SANDCASTLE', scene: true, ownSky: true, beach: true,
      background: '#7cc2ec',
      fill: [228, 198, 146],       // damp packed sand
      solidGlass: [168, 136, 94],  // windows carved in, in shadow
      ambient: 0.6,
      texture: 0.3,                // siding and shingles as ridges in the sand
      shadows: true,
      sun: [-0.62, 0.66, 0.42],    // a bright midday sun
      sunTint: [1.04, 1.0, 0.94],
      shadeTint: [0.94, 0.94, 1.0],
      ao: true,
      grain: 0.05,
      edges: false,
      plainOnly: true,
    }),
    // jb, 6 Dec 2026: "can we make one called CARTOON and make the colors a
    // little BRIGHTER and use a BLACK OUTLINE ... make it look like comic
    // inking a bit so it will look pretty similar but smoother".
    cartoon: Object.freeze({
      id: 'cartoon', label: 'CARTOON', bg: 'scene',
      background: '#ffffff',
      cartoon: Object.freeze({ lift: 0.82, saturate: 1.35, mid: 0.86, shade: 0.72 }),
      texture: 0.35,             // siding and shingles as soft lines in the colour
      ink: [0, 0, 0],
      inkAlpha: 1,
      inkW: 1.6,                 // inner lines, in pixels at 1x
      smooth: true,              // round, soft-edged, tapered pen
      outline: 'soft',
      outlineW: 2.6,             // the bold line round the house
      edges: true,
      plainOnly: true,
    }),
    // GIBLI (jb, 12 Dec 2026: a 3D look in a "STUDIO GIBLI style", jb's
    // name for it; "put gibli in the ARTIST section"): a soft hand-painted anime look -- the house's own
    // colours made warm and clear, lit by a summer sun with soft lilac
    // shadows, thin warm brown lines, in a painted countryside of big
    // cumulus and rolling green hills -- jb's ChatGPT paintings in
    // viewer/gibli/ (backdrop.js paintGibliPics), the drawn stand-in
    // (paintGibli) until they load.
    gibli: Object.freeze({
      id: 'gibli', label: 'GIBLI', artist: true, scene: true, ownSky: true, gibli: true,
      background: '#9cc8ec',
      cartoon: Object.freeze({ lift: 0.9, saturate: 1.18, mid: 0.88, shade: 0.74 }),
      shadows: true,
      sun: [-0.6, 0.62, 0.5],
      sunTint: [1.06, 1.02, 0.92],
      shadeTint: [0.9, 0.88, 1.08],
      ambient: 0.62,
      ao: true,
      texture: 0.3,
      paper: 0.35,               // jb's watercolour paper, faintly over all (backdrop.js paperOver)
      ink: [78, 56, 44],
      inkAlpha: 0.72,
      inkW: 1.1,
      smooth: true,
      outline: 'soft',
      outlineW: 1.6,
      edges: true,
      plainOnly: true,
    }),
    // jb, 5 Dec 2026: "how about a 'photorealistic' model that possible?"
    // The house's own finishes and colours, lit by the sun: cast shadows
    // from a shadow map, warm sun and blue shade, soft shadow in the
    // corners, glass reflecting, a sky behind. No lines.
    real: Object.freeze({
      id: 'real', label: 'REALISTIC', bg: 'scene',
      photo: true,   // SCENE from jb's photos (backdrop.js, viewer/real/)
      background: '#c4d6e8',
      sky: [[104, 150, 206], [214, 226, 236]],
      shadows: true,
      sun: [-0.62, 0.6, 0.5],    // a mid-afternoon sun, lower for longer shadows
      sunTint: [1.06, 1.01, 0.93],
      shadeTint: [0.9, 0.96, 1.1],
      ao: true,
      edges: false,
      plainOnly: true,
    }),
    // ── MORE ARTISTS (jb, 6 Dec 2026: "put a rendering style as 'ARTIST'
    // and then when they scroll over they can pick Van Gough, Monet...
    // lets get some other distinctive artist styles in there"; then
    // "maybe group of 7 ... Thom Thomson" and "those other ones you pick
    // look like a good idea"). Painted by paint-brush.js (TOM THOMSON) or
    // paint-artist.js (the rest) over the plain painter's picture. Each
    // brings its own sky (ownSky): the BACKGROUND chosen is not used.
    // `scene` (jb, 6 Dec 2026: "can you make Tom Thomson, Vangough, Monet
    // ... get the 'scene' type look with the ground and horizon but with
    // the artistic style for that background"): the SCENE's ground, trees,
    // horizon and clouds are painted first and the artist paints them over
    // in his own manner; below grade is left out, as SCENE does. MONDRIAN
    // keeps his flat ground: a landscape is not his.
    thomson: Object.freeze({
      id: 'thomson', label: 'TOM THOMSON', artist: true, scene: true,
      background: '#2e5f8a',
      brush: 'thomson',
      ink: [30, 24, 26],         // dark outlines round the shapes, by hand
      inkAlpha: 0.85,
      inkThick: 2,
      edges: true,
      freehand: true,
      plainOnly: true,
    }),
    seurat: Object.freeze({
      id: 'seurat', label: 'SEURAT', artist: true, ownSky: true, scene: true,
      background: '#efe6cf',
      filter: 'seurat',
      edges: false,
      plainOnly: true,
    }),
    mondrian: Object.freeze({
      id: 'mondrian', label: 'MONDRIAN', artist: true, ownSky: true,
      background: '#f3efe4',
      filter: 'mondrian',
      solidGlass: [30, 70, 160],
      texture: 0,
      ink: [12, 12, 14],
      inkAlpha: 1,
      inkW: 3.4,
      smooth: true,
      noTaper: true,             // ruled lines, the same width end to end
      outline: 'soft',
      outlineW: 3.6,
      edges: true,
      plainOnly: true,
    }),
    hokusai: Object.freeze({
      id: 'hokusai', label: 'HOKUSAI', artist: true, ownSky: true, scene: true,
      background: '#ece0c4',
      filter: 'hokusai',
      solidGlass: [56, 92, 140],
      cartoon: Object.freeze({ lift: 1, saturate: 1, mid: 0.8, shade: 0.62 }),
      texture: 0.6,
      ink: [26, 40, 78],         // Prussian-blue key block
      inkAlpha: 0.95,
      inkW: 1.25,
      smooth: true,
      outline: 'soft',
      outlineW: 1.9,
      edges: true,
      plainOnly: true,
    }),
    hopper: Object.freeze({
      id: 'hopper', label: 'HOPPER', artist: true, ownSky: true, scene: true, bg: 'scene',
      background: '#9fc0da',
      filter: 'hopper',
      shadows: true,
      sun: [0.8, 0.3, 0.3],      // a low sun raking from the side: long, hard shadows across the lawn
      sunTint: [1.14, 1.0, 0.8],
      shadeTint: [0.72, 0.82, 1.04],
      cartoon: Object.freeze({ lift: 0.97, saturate: 0.85, mid: 0.82, shade: 0.66 }),
      texture: 0.3,
      edges: false,
      plainOnly: true,
    }),
    lichtenstein: Object.freeze({
      id: 'lichtenstein', label: 'LICHTENSTEIN', artist: true, ownSky: true, scene: true,
      background: '#ffffff',
      filter: 'lichtenstein',
      solidGlass: [120, 176, 236],
      cartoon: Object.freeze({ lift: 1, saturate: 1, mid: 0.8, shade: 0.6 }),
      texture: 0,
      ink: [10, 10, 12],
      inkAlpha: 1,
      inkW: 2.2,
      smooth: true,
      outline: 'soft',
      outlineW: 3.4,
      edges: true,
      plainOnly: true,
    }),
    escher: Object.freeze({
      id: 'escher', label: 'ESCHER', artist: true, ownSky: true, scene: true,
      background: '#f7f4ea',
      filter: 'escher',
      solidGlass: [70, 74, 80],
      ink: [16, 16, 18],
      inkAlpha: 1,
      outline: true,
      edges: true,
      plainOnly: true,
    }),

    // jb, 6 Dec 2026: "for artist can you do Pablo Picasso and make a
    // really messed up 'deconstructed house'", "like a fun one". Cubist:
    // the picture broken into shards, each borrowing the house from one of
    // three viewpoints (`views`: [turn in yaw, in pitch] degrees), shifted
    // and turned, in earthy browns, ochres and grey-blues, outlined bold.
    picasso: Object.freeze({
      id: 'picasso', label: 'PICASSO', artist: true, ownSky: true,
      background: '#b9a27a',
      filter: 'picasso',
      views: Object.freeze([[0, 0], [62, 8], [-55, 22]]),
      solidGlass: [70, 92, 110],
      cartoon: Object.freeze({ lift: 1, saturate: 0.8, mid: 0.8, shade: 0.58 }),
      texture: 0.2,
      edges: false,
      plainOnly: true,
    }),
    // jb, 6 Dec 2026: "Salvador Dali, where stuff melts can you figure
    // something out like that?". The house melting like wax on a bare
    // plain, a low sun from the left (paint-artist.js dali).
    dali: Object.freeze({
      id: 'dali', label: 'DALI', artist: true, ownSky: true, scene: true,
      background: '#c99a62',
      filter: 'dali',
      shadows: true,
      sun: [-0.82, 0.3, 0.34],
      sunTint: [1.12, 1.02, 0.84],
      shadeTint: [0.7, 0.76, 1.02],
      cartoon: Object.freeze({ lift: 0.96, saturate: 1.15, mid: 0.84, shade: 0.66 }),
      texture: 0.3,
      edges: false,
      plainOnly: true,
    }),
  });

  const ORDER = ['colour', 'lines', 'freehand', 'antique', 'model', 'clay', 'real', 'cartoon', 'sand',
    'vangogh', 'monet', 'thomson', 'seurat', 'mondrian', 'hokusai', 'hopper', 'lichtenstein', 'escher', 'picasso', 'dali', 'gibli'];
  const ARTISTS = ORDER.filter(k => STYLES[k].artist);
  const of = name => STYLES[name] || STYLES.colour;
  const read = () => { try { const v = localStorage.getItem(KEY); return STYLES[v] ? v : 'colour'; } catch (e) { return 'colour'; } };
  const write = v => { try { localStorage.setItem(KEY, v); } catch (e) { /* private window */ } };

  // A small seeded random (mulberry32), so a hand-drawn line keeps the same
  // wobble frame after frame as the house is turned: it is seeded from the
  // edge's two corners in feet, not from where it lands on the screen.
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashKey(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  // One key for an edge, whichever way round it was walked, so the edge two
  // faces share is drawn once.
  const r2 = v => Math.round(v * 50);   // a quarter inch
  function edgeKey(a, b) {
    const ka = r2(a.x) + ',' + r2(a.y) + ',' + r2(a.z), kb = r2(b.x) + ',' + r2(b.y) + ',' + r2(b.z);
    return ka < kb ? ka + '|' + kb : kb + '|' + ka;
  }

  // HOW A HAND DRAWS ONE LINE, in screen pixels (s = the pixel scale, about
  // the device pixel ratio). Returns { o0, o1, at(t) } where t runs from
  // -o0 to 1 + o1 (the overshoot past each corner, as parts of the line)
  // and at(t) is how far off the true line, sideways, the pencil is.
  function stroke(key, len, s, pass) {
    const rand = rng(hashKey(key) + (pass || 0) * 7919);
    if (len < 3 * s) return { o0: 0, o1: 0, at: () => 0 };
    // Running past the corners: a few pixels, more on longer lines, never
    // more than a fifth of a short one.
    const over = Math.min(len * 0.2, (2 + Math.min(6, len * 0.03)) * s);
    const o0 = (over * (0.3 + 0.7 * rand())) / len, o1 = (over * (0.3 + 0.7 * rand())) / len;
    // A slow wave and a bow, bigger on longer lines but never much.
    const amp = Math.min(1.8, 0.35 + len * 0.004) * s * (0.6 + 0.4 * rand());
    const waves = 0.6 + rand() * (len > 200 * s ? 2.2 : 1.2);
    const phase = rand() * Math.PI * 2;
    const bow = (rand() - 0.5) * Math.min(2.5, len * 0.008) * s;
    const lift0 = (rand() - 0.5) * 1.2 * s, lift1 = (rand() - 0.5) * 1.2 * s;
    return {
      o0, o1,
      at: t => amp * Math.sin(t * Math.PI * waves + phase) + bow * Math.sin(Math.PI * Math.min(1, Math.max(0, t)))
        + lift0 + (lift1 - lift0) * t,
    };
  }

  window.DraftRenderStyle = Object.freeze({ KEY, STYLES, ORDER, ARTISTS, of, read, write, edgeKey, stroke });
})();
