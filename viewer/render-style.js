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
    colour: Object.freeze({ id: 'colour', label: 'COLOUR' }),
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
      id: 'freehand', label: 'FREEHAND',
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
      id: 'vangogh', label: 'VAN GOGH',
      background: '#2c4590',
      brush: 'vangogh',
      ink: [22, 30, 72],         // dark blue outlines, drawn by hand
      inkAlpha: 0.75,
      edges: true,
      freehand: true,
      plainOnly: true,
    }),
    monet: Object.freeze({
      id: 'monet', label: 'MONET',
      background: '#c9d4e4',
      brush: 'monet',
      edges: false,              // no lines at all: soft dabs of colour
      plainOnly: true,
    }),
    // jb, 5 Dec 2026: "one that looks like a solid white 3d printed thing
    // (no outlines) ... realistic like plastic ... like its a little 3D
    // model (textured siding or other surfaces may be good)".
    model: Object.freeze({
      id: 'model', label: 'WHITE MODEL',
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
    // jb, 6 Dec 2026: "can we make one called CARTOON and make the colors a
    // little BRIGHTER and use a BLACK OUTLINE ... make it look like comic
    // inking a bit so it will look pretty similar but smoother".
    cartoon: Object.freeze({
      id: 'cartoon', label: 'CARTOON',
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
    // jb, 5 Dec 2026: "how about a 'photorealistic' model that possible?"
    // The house's own finishes and colours, lit by the sun: cast shadows
    // from a shadow map, warm sun and blue shade, soft shadow in the
    // corners, glass reflecting, a sky behind. No lines.
    real: Object.freeze({
      id: 'real', label: 'REALISTIC',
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
  });

  const ORDER = ['colour', 'lines', 'freehand', 'vangogh', 'monet', 'model', 'real', 'cartoon'];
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

  window.DraftRenderStyle = Object.freeze({ KEY, STYLES, ORDER, of, read, write, edgeKey, stroke });
})();
