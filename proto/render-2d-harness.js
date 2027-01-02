// THE PAINTERS, MEASURED IN NODE.
//
// Coverage of the drawing has been expensive because every assertion about it
// went through a browser: serve the repo, boot a page, drive a mouse, then read
// pixels back off a canvas. That cost is why four of fifteen exports in
// render-2d.js have real coverage and eleven do not, and why each extraction
// has been moving untested code into a shared module where two pages can now
// call it.
//
// The painters do not need a browser. Every one of them takes a ctx and calls
// moveTo / lineTo / stroke / fillText on it. A fake ctx that RECORDS those
// calls makes all fifteen testable here, in milliseconds, with no server, no
// Chromium and no fixture.
//
//   node proto/render-2d-harness.js              run the checks
//   node proto/render-2d-harness.js --coverage   the mutation table
//
// --coverage is the part that matters. It re-loads render-2d.js once per
// painter with that painter's body emptied, re-runs every check, and reports
// which checks noticed. A painter whose no-op breaks nothing is not covered,
// whatever the spec names say. That is measured, not assumed -- the same
// question the browser suite is asked below, and the reason this file reports
// a table rather than a pass count.
'use strict';

const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'render-2d.js');

// Argument handling is shared: proto/harness-args.js. Both --coverage and
// --mutate work here, and anything else exits 2 rather than running the wrong
// mode quietly. That module is require()d, not source-loaded -- see its header
// for why it is the one file here that must not be mutable by the tests.
const MUTATION_MODE = require('./harness-args.js').mutationMode();

// ─── Loading, with an optional mutation ───────────────────────────────────
// render-2d.js is `if (!window.DraftRender2D) { (() => { ... })(); }` and
// touches nothing else, so a bare object is a sufficient window. Evaluating
// the source text rather than require()ing it is what makes mutation cheap:
// no module cache to defeat, and the mutation is a string edit.
function load(mutate) {
  let src = fs.readFileSync(SRC, 'utf8');
  if (mutate) src = mutate(src);
  const window = {};
  // line-styles.js first: a note's leader reads its weights and dashes
  // through window.DraftLineStyles, as a LINE does (jb, 10 Nov).
  new Function('window', fs.readFileSync(path.join(__dirname, '..', 'line-styles.js'), 'utf8'))(window);
  // geometry-2d.js too: a bent segment is stroked as the circular arc it
  // answers for (screenArc), since 11 Nov 2026.
  new Function('window', fs.readFileSync(path.join(__dirname, '..', 'geometry-2d.js'), 'utf8'))(window);
  // wall-types.js too: a plan's brick veneer asks it what a wall wears at the
  // cut and how thick that is (drawFinishVeneer2D, jb 27 Nov 2026).
  new Function('window', fs.readFileSync(path.join(__dirname, '..', 'wall-types.js'), 'utf8'))(window);
  new Function('window', src)(window);
  if (!window.DraftRender2D) throw new Error('render-2d.js defined no DraftRender2D');
  return window.DraftRender2D;
}

// Top-level painters sit at two-space indent, so the first line that is
// exactly "  }" closes one. Nested closures are indented deeper and do not
// match -- drawGrid2D's inner drawGridLines ends "    };".
function painterBody(src, name) {
  const lines = src.split('\n');
  const start = lines.findIndex(l => l.startsWith(`  function ${name}(`));
  if (start < 0) throw new Error(`no painter named ${name} in render-2d.js`);
  const end = lines.findIndex((l, i) => i > start && l === '  }');
  if (end < 0) throw new Error(`could not find the end of ${name}`);
  return { lines, start, end };
}

// Empty a painter, keeping its signature so the module still exports it.
const noop = name => src => {
  const { lines, start, end } = painterBody(src, name);
  return [...lines.slice(0, start + 1), ...lines.slice(end)].join('\n');
};

// The named hole: strokeSegPath2D's curved branch. Deleting it leaves a
// painter that draws every segment straight.
const dropBulge = src => {
  const before = src;
  const out = src.replace(
    '    traceSegTo2D(ctx, toS, seg, env, b);\n    ctx.stroke();',
    '    ctx.lineTo(b.x, b.y);\n    ctx.stroke();',
  );
  if (out === before) throw new Error('dropBulge matched nothing -- the branch moved');
  return out;
};

// A-DIMS-INT strings both faces of every wall, so a figure narrower than its
// own run is now routine rather than a corner case. The painter steps it
// down; this puts that back to one size, which is what the sheet looked like
// before and what it would silently return to if the branch were ever
// dropped.
const neverShrinkTheFigure = src => {
  const before = src;
  const out = src.replace(
    'ctx.measureText(label).width > room ? TIGHT_FONT : FULL_FONT',
    'FULL_FONT',
  );
  if (out === before) throw new Error('neverShrinkTheFigure matched nothing -- the rule moved');
  return out;
};

// And the other way: shrinking EVERY figure passes any check that only asks
// whether small runs are stepped down, so the rule needs a mutant that is
// wrong in the generous direction too.
const alwaysShrinkTheFigure = src => {
  const before = src;
  const out = src.replace(
    'ctx.measureText(label).width > room ? TIGHT_FONT : FULL_FONT',
    'TIGHT_FONT',
  );
  if (out === before) throw new Error('alwaysShrinkTheFigure matched nothing -- the rule moved');
  return out;
};

// The other named hole: drawWallSeg2D's mitre path. MODEL.html passes
// joins = null, so every wall butts and this half of the painter does not run
// in the live page at all -- which is exactly why it could rot unnoticed.
const dropMitre = src => {
  const before = src;
  const out = src.replace(
    `      if (!joins || !joins.has(pt)) return { point: fallback, resolved: false };
      const join = joins.get(pt);
      if (!join || join.type === 'none') return { point: fallback, resolved: false };`,
    `      return { point: fallback, resolved: false };
      const join = joins.get(pt);`,
  );
  if (out === before) throw new Error('dropMitre matched nothing -- joinPoint moved');
  return out;
};

// drawOrigin2D's colour contract has two halves and they fail differently, so
// they get a mutation each: one page loses its skin, the other loses its
// marker. A single mutation deleting the whole expression would be caught by
// either check and would not tell them apart.
const dropOriginEnvColour = src => {
  const before = src;
  const out = src.replace(
    "ctx.strokeStyle = (env.colors && env.colors.origin) || '#966b0b';",
    "ctx.strokeStyle = '#966b0b';",
  );
  if (out === before) throw new Error('dropOriginEnvColour matched nothing -- the colour line moved');
  return out;
};

// THE ROOF'S COLOUR, AND THE THREE THINGS DERIVED FROM IT.
//
// Until 4 Sep drawRoof2D hardcoded #7a4a21 in FOUR places -- the outline, the
// GABLE tag, the corner dots -- plus the wash and the EAVE tag as
// rgba(122,74,33,...), the same colour in decimal, which no search for the hex
// finds. It is one role now, and the wash and tags are derived from it inside
// the painter. These mutations break each half of that separately, because a
// check that only looked at the outline would pass with the wash left behind
// on the old brown, which is a roof outlined in one colour and filled in
// another.
const dropRoofEnvColour = src => {
  const before = src;
  const out = src.replace(
    "const roofColor = (env.colors && env.colors.roof) || '#7a4a21';",
    "const roofColor = '#7a4a21';",
  );
  if (out === before) throw new Error('dropRoofEnvColour matched nothing -- the colour line moved');
  return out;
};

const dropRoofGuideEnvColour = src => {
  const before = src;
  const out = src.replace(
    "ctx.strokeStyle = referenceColor || (env.colors && env.colors.roofGuide) || '#a3703f';",
    "ctx.strokeStyle = referenceColor || '#a3703f';",
  );
  if (out === before) throw new Error('dropRoofGuideEnvColour matched nothing -- the guide line moved');
  return out;
};

const unDeriveRoofWash = src => {
  const before = src;
  const out = src.replace(
    "ctx.fillStyle = atAlpha(roofColor, 0.07);",
    "ctx.fillStyle = 'rgba(122,74,33,0.07)';",
  );
  if (out === before) throw new Error('unDeriveRoofWash matched nothing -- the wash line moved');
  return out;
};

const unDeriveShapePreview = src => {
  const before = src;
  const out = src.replace(
    "ctx.strokeStyle = preview ? atAlpha(env.shapeColor, 0.72) : (lineInk || env.shapeColor);",
    "ctx.strokeStyle = preview ? 'rgba(63,143,122,0.72)' : (lineInk || env.shapeColor);",
  );
  if (out === before) throw new Error('unDeriveShapePreview matched nothing -- the preview line moved');
  return out;
};

const dropOriginFallback = src => {
  const before = src;
  const out = src.replace(
    "ctx.strokeStyle = (env.colors && env.colors.origin) || '#966b0b';",
    'ctx.strokeStyle = env.colors && env.colors.origin;',
  );
  if (out === before) throw new Error('dropOriginFallback matched nothing -- the colour line moved');
  return out;
};

const dropWallEnvColours = src => {
  const before = src;
  const out = src
    .replace("const wallFill      = wallColors.wall            || '#ffffff';",
             "const wallFill      = '#ffffff';")
    .replace("const wallEdge      = wallColors.wallEdge        || '#1d1f20';",
             "const wallEdge      = '#1d1f20';");
  if (out === before) throw new Error('dropWallEnvColours matched nothing -- the resolver moved');
  return out;
};

// The opposite slip: the env is read but nothing catches a caller that
// supplies none. MODEL.dc.html is exactly that caller today, so this one
// would blank every wall on the live page rather than in a test.
const dropWallColourFallback = src => {
  const before = src;
  const out = src
    .replace("wallColors.wall            || '#ffffff'", 'wallColors.wall')
    .replace("wallColors.wallEdge        || '#1d1f20'", 'wallColors.wallEdge');
  if (out === before) throw new Error('dropWallColourFallback matched nothing -- the resolver moved');
  return out;
};

// The body and the boundary are two decisions, not one. A skin that darkens
// the poche and lightens the line is exactly the case where confusing them
// paints the dots into the wall they are meant to mark.
const wallDotsTakeTheFill = src => {
  const before = src;
  const out = src.replace('      ctx.fillStyle = wallEdge;\n      const DOT_R = 2.5;',
                          '      ctx.fillStyle = wallFill;\n      const DOT_R = 2.5;');
  if (out === before) throw new Error('wallDotsTakeTheFill matched nothing -- the dot fill moved');
  return out;
};

// A CONSTANT painter: every fixture draws a stall. Not a deleted painter --
// this one still draws, and draws something real -- it just ignores what it
// was asked for. This is the mutation the two equality checks in
// drawFixture2D exist to catch, and the reason their control is a
// differential rather than "the tape is not empty": an equality between two
// outputs of one function is satisfied by ANY constant function, of which a
// broken one returning nothing is only the loudest case. A "not empty" guard
// would let this one straight through.
const constantFixture = src => {
  const before = src;
  const out = src.replace('    const kind = fixture.kind;', "    const kind = 'stall';");
  if (out === before) throw new Error('constantFixture matched nothing -- the kind dispatch moved');
  return out;
};

// ─── The recording ctx ────────────────────────────────────────────────────
// A canvas context is a big surface and the painters use a lot of it, so this
// records through a Proxy rather than enumerating methods: any call lands on
// the tape as { op, args }, any assignment as { op: 'set', prop, value }.
//
// Three things it cannot fake away. measureText must return a width or every
// painter that centres a label divides by undefined -- it returns a
// proportional stand-in, so tests may assert that a box is drawn around the
// text but never its exact pixel width. Drawing state that a painter reads
// back must have a plausible default, hence the seeded values.
//
// And clip() is RECORDED BUT NOT ENFORCED. A real canvas clips drawing to the
// current path; a tape cannot. drawWallSeg2D fills each layer band, clips to
// it, then rules diagonal hatch lines far outside it and lets the clip cut
// them back -- so the hatch geometry on the tape runs well past the wall.
// Measuring a wall's thickness off the whole tape therefore reads too wide.
// Geometry assertions use boundaryPass() below, which is the unclipped pass.
function recordingCtx() {
  const tape = [];
  const state = {
    globalAlpha: 1, lineWidth: 1, strokeStyle: '#000', fillStyle: '#000',
    font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
    lineCap: 'butt', lineJoin: 'miter', miterLimit: 10,
    globalCompositeOperation: 'source-over', shadowBlur: 0, shadowColor: 'transparent',
    canvas: { width: 800, height: 600 },
    tape,
    measureText(text) {
      tape.push({ op: 'measureText', args: [text] });
      return { width: String(text).length * 6 };
    },
    createLinearGradient(...args) {
      tape.push({ op: 'createLinearGradient', args });
      return { addColorStop: (...a) => tape.push({ op: 'addColorStop', args: a }) };
    },
    createPattern(...args) { tape.push({ op: 'createPattern', args }); return null; },
  };
  return new Proxy(state, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (typeof prop === 'symbol') return undefined;
      return (...args) => { tape.push({ op: String(prop), args }); };
    },
    set(target, prop, value) {
      tape.push({ op: 'set', prop: String(prop), value });
      target[prop] = value;
      return true;
    },
  });
}

// Reading the tape.
const calls = (ctx, op) => ctx.tape.filter(e => e.op === op).map(e => e.args);
const count = (ctx, op) => calls(ctx, op).length;
const sets = (ctx, prop) => ctx.tape.filter(e => e.op === 'set' && e.prop === prop).map(e => e.value);
const painted = ctx => ctx.tape.some(e => ['stroke', 'fill', 'fillText', 'fillRect', 'drawImage', 'strokeRect'].includes(e.op));

// Everything after the last restore(): for drawWallSeg2D that is the boundary
// lines, end caps and endpoint dots -- the part drawn with no clip in force,
// and so the only part whose coordinates a tape can be trusted on.
const boundaryPass = ctx => {
  let last = -1;
  ctx.tape.forEach((e, i) => { if (e.op === 'restore') last = i; });
  const slice = ctx.tape.slice(last + 1);
  return { tape: slice, ...Object.fromEntries([]) };
};
const spanY = ctx => {
  const ys = boundaryPass(ctx).tape
    .filter(e => e.op === 'moveTo' || e.op === 'lineTo')
    .map(e => e.args[1]);
  return { min: Math.min(...ys), max: Math.max(...ys) };
};

// A world→screen transform with a real scale and offset, so a painter that
// forgets to project is visible: unprojected world feet would land near zero.
const toS = p => ({ x: 400 + (p.x || 0) * 10, y: 300 + (p.z || 0) * 10 });

// ─── The checks ───────────────────────────────────────────────────────────
const SUITES = [];
const suite = (painter, name, fn) => SUITES.push({ painter, name, fn });

// ── drawFinishVeneer2D: brick outside the wall on a plan (jb, 27 Nov 2026) ──
// The wall runs x 0..20 at z 0 on a 'left' line, so its body is +z and the
// veneer -z, 4 5/8" deep. Siding is half an inch and is not drawn; a window
// breaks the veneer the way it breaks the wall.
suite('drawFinishVeneer2D', 'brick is a hatched strip outside the face, broken at a window; siding is nothing', R => {
  const wall = finish => ({ id: 'w', start: { x: 0, z: 0 }, end: { x: 20, z: 0 }, levelId: 3, view: 'plan',
    wallType: 'stud_2x6', topHeight: 8, refLine: 'left', finish });
  const outer = ctx => calls(ctx, 'lineTo').concat(calls(ctx, 'moveTo'));
  const siding = recordingCtx();
  R.drawFinishVeneer2D(siding, toS, [wall('siding_h')], { colors: {} }, []);
  expect('half an inch of siding draws nothing', siding.tape.length, 0);
  const whole = recordingCtx();
  R.drawFinishVeneer2D(whole, toS, [wall('brick')], { colors: {} }, []);
  expect('brick fills one strip', count(whole, 'fill'), 1);
  const ys = outer(whole).map(([, y]) => y);
  // toS puts z 0 at y 300, 10 px a foot: the veneer reaches y 300 - 3.85.
  expect('it sits outside the face, never on the body side', ys.every(y => y <= 300 + 1e-6), true);
  expect('it is the brick deep', ys.some(y => Math.abs(y - (300 - 4.625 / 12 * 10)) < 0.01), true);
  const broken = recordingCtx();
  R.drawFinishVeneer2D(broken, toS, [wall('brick')], { colors: {} },
    [{ id: 'o', wallId: 'w', type: 'window', offset: 10, width: 4 }]);
  expect('a window cuts it in two', count(broken, 'fill'), 2);
  const right = recordingCtx();
  R.drawFinishVeneer2D(right, toS, [{ ...wall('brick'), refLine: 'right' }], { colors: {} }, []);
  expect('a right line puts it on the other side', outer(right).map(([, y]) => y).every(y => y >= 300 - 1e-6), true);
});

// ── strokeSegPath2D: the straight branch and the curved one ──
suite('strokeSegPath2D', 'a straight segment strokes a line, not a curve', R => {
  const ctx = recordingCtx();
  R.strokeSegPath2D(ctx, toS, { start: { x: 0, z: 0 }, end: { x: 10, z: 0 } }, {
    controlPoint: () => { throw new Error('controlPoint asked for on a straight segment'); },
  });
  expect('one lineTo', count(ctx, 'lineTo'), 1);
  expect('no curve', count(ctx, 'quadraticCurveTo'), 0);
  expect('the line ends at the projected end', JSON.stringify(calls(ctx, 'lineTo')[0]), '[500,300]');
  expect('it strokes', count(ctx, 'stroke'), 1);
});

suite('strokeSegPath2D', 'a bulged segment is a circular arc through its middle', R => {
  const ctx = recordingCtx();
  // A bulge of 0.5 puts the middle 0.25 off a 10ft chord: radius 50.125
  // about (5, -49.875), which toS puts at (450, -198.75), 501.25 px.
  const seg = { start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, bulge: 0.5 };
  R.strokeSegPath2D(ctx, toS, seg, { controlPoint: () => { throw new Error('the quadratic is not asked for'); } });
  expect('it is an arc', count(ctx, 'arc'), 1);
  expect('not a quadratic', count(ctx, 'quadraticCurveTo'), 0);
  expect('and does NOT draw the chord', count(ctx, 'lineTo'), 0);
  const [cx, cy, r] = calls(ctx, 'arc')[0];
  expect('about the circle\'s centre, at its radius',
    [cx, cy, r].map(v => Math.round(v * 100) / 100).join(','), '450,-198.75,501.25');
});

suite('traceSegTo2D', 'a straight segment is a lineTo, a bent one an arc, on the path already open', R => {
  const ctx = recordingCtx();
  ctx.beginPath(); ctx.moveTo(400, 300);
  R.traceSegTo2D(ctx, toS, { start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, bulge: 0 }, {});
  expect('straight: one lineTo to the end', JSON.stringify(calls(ctx, 'lineTo')), '[[500,300]]');
  expect('straight: no arc', count(ctx, 'arc'), 0);
  R.traceSegTo2D(ctx, toS, { start: { x: 10, z: 0 }, end: { x: 20, z: 0 }, bulge: 10 }, {});
  expect('bent: one arc', count(ctx, 'arc'), 1);
  expect('bent: no second lineTo', count(ctx, 'lineTo'), 1);
  // A half circle of radius 5 about (15, 0): centre (550, 300), 50 px.
  const [cx, cy, r] = calls(ctx, 'arc')[0];
  expect('the half circle about its centre', [cx, cy, r].map(v => Math.round(v)).join(','), '550,300,50');
  expect('it does not stroke -- the caller owns the path', count(ctx, 'stroke'), 0);
});

// ── drawLineArrows2D: arrow ends on a drawn LINE (jb, 16 Nov) ──
suite('drawLineArrows2D', 'START heads the first-click end, END the last, BOTH both, none none', R => {
  const seg = extra => ({ start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, ...extra });
  const tips = arrows => {
    const ctx = recordingCtx();
    R.drawLineArrows2D(ctx, toS, seg({ arrows }));
    return calls(ctx, 'moveTo').map(a => JSON.stringify(a));
  };
  expect('no key: no heads', tips(undefined).length, 0);
  expect('START: one head at the start', tips('start').join(';'), '[400,300]');
  expect('END: one head at the end', tips('end').join(';'), '[500,300]');
  expect('BOTH: both', tips('both').join(';'), '[400,300];[500,300]');
  const ctx = recordingCtx();
  R.drawLineArrows2D(ctx, toS, seg({ arrows: 'end' }));
  expect('a head is filled', count(ctx, 'fill'), 1);
  // FINE: 9 + 2 = 11 px back along the line, splayed 0.3 rad.
  const back = calls(ctx, 'lineTo')[0];
  expect('the head points back down the line', Math.round(back[0]), Math.round(500 - 11 * Math.cos(0.3)));
});
suite('drawLineArrows2D', 'on a bent line the head lies along the arc, not the chord', R => {
  // A half circle bulging to the left of travel: at the end it arrives
  // heading straight back across the chord, so the head opens sideways.
  const ctx = recordingCtx();
  R.drawLineArrows2D(ctx, toS, { start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, bulge: 10, arrows: 'end' });
  const [a, b] = calls(ctx, 'lineTo');
  const midX = (a[0] + b[0]) / 2;
  expect('the head\'s base sits square to the chord at the tip', Math.abs(midX - 500) < 2, true);
});

// ── drawGrid2D: the datum rule and the zoom ladder ──
suite('drawGrid2D', 'no datum, no grid', R => {
  const ctx = recordingCtx();
  R.drawGrid2D(ctx, 800, 600, { datum: null, halfH: 30, gridFine: '#111', gridMajor: '#222', gridCoarse: '#333' });
  expect('nothing is painted at all', ctx.tape.length, 0);
});

suite('drawGrid2D', 'zoomed in draws 1ft and 10ft, never 100ft', R => {
  const ctx = recordingCtx();
  R.drawGrid2D(ctx, 800, 600, {
    datum: { x: 0, z: 0 }, halfH: 20, camX: 0, camZ: 0,
    gridFine: '#f1f1f1', gridMajor: '#f10f10', gridCoarse: '#c0c0c0',
  });
  expect('two passes', count(ctx, 'stroke'), 2);
  expect('the fine colour is used', sets(ctx, 'strokeStyle').includes('#f1f1f1'), true);
  expect('the coarse colour is NOT', sets(ctx, 'strokeStyle').includes('#c0c0c0'), false);
});

suite('drawGrid2D', 'zoomed out draws 10ft and 100ft, never 1ft', R => {
  const ctx = recordingCtx();
  R.drawGrid2D(ctx, 800, 600, {
    datum: { x: 0, z: 0 }, halfH: 200, camX: 0, camZ: 0,
    gridFine: '#f1f1f1', gridMajor: '#f10f10', gridCoarse: '#c0c0c0',
  });
  expect('two passes', count(ctx, 'stroke'), 2);
  expect('the coarse colour is used', sets(ctx, 'strokeStyle').includes('#c0c0c0'), true);
  expect('the fine colour is NOT', sets(ctx, 'strokeStyle').includes('#f1f1f1'), false);
});

suite('drawGrid2D', 'the grid counts from the datum, not from the world origin', R => {
  const lineXs = datum => {
    const ctx = recordingCtx();
    R.drawGrid2D(ctx, 800, 600, {
      datum, halfH: 20, camX: 0, camZ: 0,
      gridFine: '#f1f1f1', gridMajor: '#f10f10', gridCoarse: '#c0c0c0',
    });
    return calls(ctx, 'moveTo').map(a => a[0]).join(',');
  };
  const atOrigin = lineXs({ x: 0, z: 0 });
  const offset = lineXs({ x: 0.5, z: 0.5 });
  expect('moving the datum half a foot moves the lines', atOrigin === offset, false);
});

// ── drawOrigin2D ──
suite('drawOrigin2D', 'no datum, no marker', R => {
  const ctx = recordingCtx();
  R.drawOrigin2D(ctx, toS, { datum: null });
  expect('nothing is painted', ctx.tape.length, 0);
});

suite('drawOrigin2D', 'the marker stands on the datum', R => {
  const ctx = recordingCtx();
  R.drawOrigin2D(ctx, toS, { datum: { x: 10, z: 20 }, elev: 0 });
  expect('a ring is drawn', count(ctx, 'arc'), 1);
  const [cx, cy] = calls(ctx, 'arc')[0];
  expect('centred on the projected datum x', cx, 500);
  expect('centred on the projected datum z', cy, 500);
  expect('with a crosshair through it', count(ctx, 'moveTo'), 2);
});

// The datum marker was the one painter a skinned page could not re-colour: its
// green was a literal. Now it reads env.colors.origin and keeps the literal as
// the fallback. Both halves need pinning, and separately -- a check that only
// proves the supplied colour wins would pass on a painter that had lost its
// fallback, and vice versa.
//
// This is also why the assertion is on the tape and not on pixels: the browser
// spec for this marker measured ANTI-ALIASING around the ring rather than the
// stroke colour, which is why it could fail on a clean tree. A recorded
// strokeStyle has no such ambiguity.
suite('drawOrigin2D', 'a caller that supplies a colour gets it', R => {
  const ctx = recordingCtx();
  R.drawOrigin2D(ctx, toS, {
    datum: { x: 0, z: 0 }, elev: 0, colors: { origin: '#ff00aa' },
  });
  expect('the marker is stroked in the skin colour', sets(ctx, 'strokeStyle')[0], '#ff00aa');
});

suite('drawOrigin2D', 'a caller that supplies none keeps the literal', R => {
  const ctx = recordingCtx();
  R.drawOrigin2D(ctx, toS, { datum: { x: 0, z: 0 }, elev: 0 });
  expect('the fallback is the day value', sets(ctx, 'strokeStyle')[0], '#966b0b');
});

// A colors object is not the same as an origin colour in it. The page that
// skins SOME painters and not this one must still get a visible marker.
suite('drawOrigin2D', 'a colours object without an origin key still falls back', R => {
  const ctx = recordingCtx();
  R.drawOrigin2D(ctx, toS, { datum: { x: 0, z: 0 }, elev: 0, colors: { grid: '#123456' } });
  expect('the fallback still applies', sets(ctx, 'strokeStyle')[0], '#966b0b');
});

// Ring and crosshair are one colour decision, not two. If a later edit gives
// the crosshair its own strokeStyle, a skinned page could re-colour half the
// marker -- which is the original defect back in a smaller form.
suite('drawOrigin2D', 'the whole marker is one colour decision', R => {
  const ctx = recordingCtx();
  R.drawOrigin2D(ctx, toS, {
    datum: { x: 0, z: 0 }, elev: 0, colors: { origin: '#ff00aa' },
  });
  expect('strokeStyle is set exactly once', sets(ctx, 'strokeStyle').length, 1);
  expect('both strokes use it', count(ctx, 'stroke'), 2);
});

// ── drawUnderlays2D: four separate refusals ──
const underlayEnv = over => ({
  isPrinting: false,
  activeLevel: { id: 'L1' },
  underlays: [{ id: 'u1', levelId: 'L1', x: 0, z: 0, widthFt: 20, heightFt: 14, opacity: 0.5 }],
  imageFor: () => ({ tag: 'image' }),
  ...over,
});

// Each refusal below is stated as a DIFFERENTIAL: the same fixture with one
// field changed, asserted against the same fixture without it. A bare
// "nothing was drawn" is the weakest assertion in the harness -- it passes on
// a painter that has been deleted, on a fixture that was silently malformed,
// and on a refusal for entirely the wrong reason. Pairing each one with its
// control is what makes it evidence rather than an absence.
//
// It also stops the coverage table lying about this painter. Refusal-only
// checks scored it 1/5 against a no-op, the worst row in the suite, when the
// truth was that four of its five checks assert absence and a deleted painter
// satisfies them for free. A low no-op score licenses two readings -- weak
// checks, or checks that assert absence -- and the number cannot tell them
// apart. These pairs settle it: after this, a no-op breaks all five.
const underlayDraws = (R, over) => {
  const ctx = recordingCtx();
  R.drawUnderlays2D(ctx, toS, underlayEnv(over));
  return { images: count(ctx, 'drawImage'), painted: ctx.tape.length };
};

// A DXF UNDERLAY is its own lines, not a picture: drawn in the file's
// colours with its colour 7 in the page's ink, one stroke per colour, the
// layers switched off left out, `dxfUnits` feet to a unit.
const dxfGeo = () => ({
  dxf: true,
  bounds: { minX: 0, minY: 0, maxX: 24, maxY: 12 },
  paths: [
    { layer: 'WALLS', color: '#ff0000', pts: [0, 0, 24, 0], closed: false, box: [0, 0, 24, 0] },
    { layer: 'WALLS', color: '#ff0000', pts: [0, 12, 24, 12], closed: false, box: [0, 12, 24, 12] },
    { layer: 'FURN', color: null, pts: [0, 0, 24, 12], closed: false, box: [0, 0, 24, 12] },
    { layer: 'NOTES', color: '#00ff00', pts: [0, 0, 0, 12], closed: false, box: [0, 0, 0, 12] },
  ],
  texts: [],
  layers: [],
});
const dxfDraws = (R, more = {}) => {
  const ctx = recordingCtx();
  R.drawUnderlays2D(ctx, toS, underlayEnv({
    underlays: [{ id: 'u1', levelId: 'L1', kind: 'dxf', x: 0, z: 0, widthFt: 2, heightFt: 1, opacity: 0.8,
      dxfUnits: 'in', hiddenLayers: ['NOTES'], ...more }],
    imageFor: () => dxfGeo(),
    dxfInk: '#abcdef',
  }));
  return ctx;
};

suite('drawUnderlays2D', 'a DXF draws its own lines in its own colours, never as a picture', R => {
  const ctx = dxfDraws(R);
  expect('no picture', count(ctx, 'drawImage'), 0);
  expect('one stroke per colour shown', count(ctx, 'stroke'), 2);
  expect('the file\'s red and, for its colour 7, the page\'s ink',
    JSON.stringify(sets(ctx, 'strokeStyle').filter(c => c !== '#000').sort()), JSON.stringify(['#abcdef', '#ff0000']));
  expect('the layer switched off is left out', count(ctx, 'moveTo'), 3);
  expect('and shows again when it is switched on', count(dxfDraws(R, { hiddenLayers: [] }), 'moveTo'), 4);
});

suite('drawUnderlays2D', 'a DXF is full size in the unit its numbers are in', R => {
  // 24 file units across: 2 ft in inches, 24 ft in feet. toS is 10 px a foot.
  const across = ctx => {
    const xs = ctx.tape.filter(e => e.op === 'moveTo' || e.op === 'lineTo').map(e => e.args[0]);
    return Math.round(Math.max(...xs) - Math.min(...xs));
  };
  expect('24 inches is 20 px', across(dxfDraws(R)), 20);
  expect('24 feet is 240 px', across(dxfDraws(R, { dxfUnits: 'ft' })), 240);
});

suite('drawUnderlays2D', 'a printing page draws no underlay', R => {
  expect('nothing is painted', underlayDraws(R, { isPrinting: true }).painted, 0);
  expect('but the same page prints one when it is not printing',
    underlayDraws(R, {}).images, 1);
});

suite('drawUnderlays2D', 'an underlay belonging to another level is skipped', R => {
  expect('nothing is drawn', underlayDraws(R, { activeLevel: { id: 'L2' } }).images, 0);
  expect('and the same underlay draws on its own level',
    underlayDraws(R, { activeLevel: { id: 'L1' } }).images, 1);
});

suite('drawUnderlays2D', 'an underlay whose image has not loaded is skipped', R => {
  expect('nothing is drawn', underlayDraws(R, { imageFor: () => null }).images, 0);
  expect('and the same underlay draws once its image arrives',
    underlayDraws(R, { imageFor: () => ({ tag: 'image' }) }).images, 1);
});

// The threshold matters as much as the refusal: too eager and a legitimately
// small underlay vanishes. So the control here is a SMALL one that still
// draws, not the 20ft default -- that is what pins the cut-off in place.
suite('drawUnderlays2D', 'a sub-pixel underlay is skipped rather than drawn as a smear', R => {
  const at = (widthFt, heightFt) => underlayDraws(R, {
    underlays: [{ id: 'u1', levelId: 'L1', x: 0, z: 0, widthFt, heightFt, opacity: 1 }],
  }).images;
  expect('nothing is drawn for a sub-pixel one', at(0.05, 0.05), 0);
  expect('but a small one above the cut-off still draws', at(1, 1), 1);
});

suite('drawUnderlays2D', 'a real underlay is drawn at its own opacity', R => {
  const ctx = recordingCtx();
  R.drawUnderlays2D(ctx, toS, underlayEnv());
  expect('one image', count(ctx, 'drawImage'), 1);
  const [, left, top, w, h] = calls(ctx, 'drawImage')[0];
  expect('left edge projected', left, 300);
  expect('top edge projected', top, 230);
  expect('width in screen units', w, 200);
  expect('height in screen units', h, 140);
  expect('its opacity is applied', sets(ctx, 'globalAlpha')[0], 0.5);
  expect('and the state is put back', count(ctx, 'restore'), 1);
});

// TURNED WITH THE HOUSE (Movie, 7 Oct: "have it turn traced images too"):
// the footprint's sides are already swapped, so the picture is drawn the
// other way round and turned a quarter about the footprint's centre.
suite('drawUnderlays2D', 'a turned underlay is drawn turned, not squeezed', R => {
  const ctx = recordingCtx();
  const env = underlayEnv();
  env.underlays = env.underlays.map(u => ({ ...u, turn: 1 }));
  R.drawUnderlays2D(ctx, toS, env);
  expect('one image', count(ctx, 'drawImage'), 1);
  const [, left, top, w, h] = calls(ctx, 'drawImage')[0];
  expect('drawn the footprint\'s height wide', w, 140);
  expect('and its width tall', h, 200);
  expect('centred on the footprint', [left, top].join(), [-70, -100].join());
  expect('turned a quarter clockwise', calls(ctx, 'rotate')[0][0], Math.PI / 2);
});

// ── drawBeam2D and drawColumn2D ──
// Structure the drafter never drew. BUILD HOUSE lands a mid-span beam and its
// teleposts whenever a clear span passes 19', so these two paint entities that
// already exist in every built house.
//
// SENTINELS, for the same reason the roof and shape suites use them: asserting
// against the real skin value would pass with a literal still in place, which
// is exactly the fault both of those suites were written to catch. #7a4a21 and
// #1d1f20 are the old page's own beam and column colours, and both are known
// failures on the night ground -- so a check that accepted them would be
// blessing the bug.
const SENTINEL_BEAM = '#0088ff';
const SENTINEL_COLUMN = '#ff00aa';
const structEnv = over => ({
  beamColor: SENTINEL_BEAM, columnColor: SENTINEL_COLUMN,
  labelFont: '600 9px sans-serif', isPrinting: false, ...over,
});
const SPAN = { id: 1, start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, mode: 'flush' };

suite('drawBeam2D', 'a flush beam is a dash-dot line in the skin colour', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, SPAN, {}, structEnv());
  expect('stroked in the skin colour', sets(ctx, 'strokeStyle').includes(SENTINEL_BEAM), true);
  expect('and no old-page brown survives',
    sets(ctx, 'strokeStyle').map(String).some(v => v.includes('7a4a21')), false);
  // jb, 19 Nov 2026: "make the beam dash-dot", flush or dropped alike.
  expect('a flush beam is dash-dot',
    JSON.stringify(calls(ctx, 'setLineDash')[0]), '[[28,9,3,9]]');
  expect('it says which kind it is', calls(ctx, 'fillText')[0][0], 'FLUSH BEAM');
});

suite('drawBeam2D', 'a dropped beam is dash-dot too, and says so', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, { ...SPAN, mode: 'dropped' }, {}, structEnv());
  expect('dash-dot', JSON.stringify(calls(ctx, 'setLineDash')[0]), '[[28,9,3,9]]');
  expect('and labelled DROPPED', calls(ctx, 'fillText')[0][0], 'DROPPED BEAM');
});

suite('drawBeam2D', 'with span tags the name leaves FLUSH / DROPPED to the spans', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, { ...SPAN, mode: 'dropped' }, { spanTags: true, depthLabel: '14"' }, structEnv());
  expect('named as the LVL', calls(ctx, 'fillText')[0][0], 'ENGD LVL BEAM');
  const tags = recordingCtx();
  const hits = R.drawBeamSpanTags2D(tags, toS, R.beamSpans([{ ...SPAN, id: 9, mode: 'dropped' }], []), {}, structEnv());
  expect('one tag on the one span', calls(tags, 'fillText').map(c => c[0]).join(','), 'DROPPED');
  expect('and a place to click it', hits.length, 1);
});

suite('drawBeam2D', 'a printing pass draws the beam and drops the label', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, SPAN, {}, structEnv({ isPrinting: true }));
  expect('the span is still stroked', count(ctx, 'stroke') > 0, true);
  expect('but nothing is written', count(ctx, 'fillText'), 0);
});

// ── THE SAME BEAM SEEN FROM THE FLOOR IT HOLDS UP ───────────────────────────
//
// Movie, 13 Oct: "the main floor support beam should show on the MAIN FLOOR
// (layout) and the foundation plan". One record, two sheets -- the second one
// draws it as context, so it has to be TELLABLE from a beam that is really on
// this plan, and it still has to print. TELLABLE BY WEIGHT, NOT BY WORD since
// jb, 25 Nov 2026: "don't show BELOW, just ENGINEERED LVL".
suite('drawBeam2D', 'a beam below reads as below, and still prints', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, SPAN, { below: true }, structEnv());
  expect('its name carries no BELOW', calls(ctx, 'fillText')[0][0], 'FLUSH BEAM');
  expect('and is drawn lighter than one on this plan',
    sets(ctx, 'globalAlpha').pop() < 1, true);
  // NOT HIDDEN FROM THE PRINTER. The sheet that goes out carrying the beam
  // under the floor is the whole of the request, so this is alpha and not a
  // no-print rule.
  const printed = recordingCtx();
  R.drawBeam2D(printed, toS, SPAN, { below: true }, structEnv({ isPrinting: true }));
  expect('the span prints', count(printed, 'stroke') > 0, true);
  // A dropped beam keeps saying it is dropped.
  const dropped = recordingCtx();
  R.drawBeam2D(dropped, toS, { ...SPAN, mode: 'dropped' }, { below: true }, structEnv());
  expect('and a dropped one says dropped', calls(dropped, 'fillText')[0][0], 'DROPPED BEAM');
});

// AND A BEAM ON THIS PLAN IS NOT DIMMED, which is the half that makes the
// check above mean anything: without it, drawing every beam faint passes.
suite('drawBeam2D', 'a beam on this plan is at full weight and says nothing about below', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, SPAN, {}, structEnv());
  expect('no dimming', sets(ctx, 'globalAlpha').length, 0);
  expect('and no BELOW on the label', calls(ctx, 'fillText')[0][0], 'FLUSH BEAM');
});

// ── THE BEAM IN THE FLOOR SYSTEM OVER THIS PLAN ──────────────────────────
//
// Movie, 16 Oct (MAIN FL PLAN sheet 7): "anything above the cut is drawn
// lighter weight with a dash-dot line -- the beam in the floor system above
// (or dropped) on the floor it is over (columns already shown)". So a beam
// handed in as `above` is dash-dot WHATEVER its mode -- the dash-dot says
// "over the cut", the label says FLUSH or DROPPED -- lighter, thinner, and
// it prints, because the walls plan that goes out is the whole point.
// THE LITERALS ARE PINNED HERE ON PURPOSE: the module keeps them to itself
// (it exports painters, not numbers), so the only way a reader learns what
// "dash-dot" and "lighter" mean on paper is this check.
const OVERHEAD_DASH_DOT = [20, 7, 3, 7];
const OVERHEAD_DASH = [6, 4];
const OVERHEAD_ALPHA = 0.5;
const UPPER_DEPTH_FT = 1;
suite('drawBeam2D', 'a beam above is dash-dot, lighter, at the beam weight, and says ABOVE', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, SPAN, { above: true }, structEnv());
  expect('dash-dot', JSON.stringify(calls(ctx, 'setLineDash')[0]), JSON.stringify([OVERHEAD_DASH_DOT]));
  expect('lighter', sets(ctx, 'globalAlpha').pop(), OVERHEAD_ALPHA);
  // jb, 19 Nov 2026: bolder -- the foundation plan's 3px, everywhere.
  expect('at the 3px a beam on its plan has', sets(ctx, 'lineWidth')[0], 3);
  expect('labelled ABOVE', calls(ctx, 'fillText')[0][0], 'FLUSH BEAM ABOVE');
  const dropped = recordingCtx();
  R.drawBeam2D(dropped, toS, { ...SPAN, mode: 'dropped' }, { above: true }, structEnv());
  expect('a dropped one is dash-dot too, not the dropped dash',
    JSON.stringify(calls(dropped, 'setLineDash')[0]), JSON.stringify([OVERHEAD_DASH_DOT]));
  expect('and says it is dropped', calls(dropped, 'fillText')[0][0], 'DROPPED BEAM ABOVE');
  const printed = recordingCtx();
  R.drawBeam2D(printed, toS, SPAN, { above: true }, structEnv({ isPrinting: true }));
  expect('it prints', count(printed, 'stroke') > 0, true);
});

// ── THE UPPER CABINETS OVER A KITCHEN PIECE ──────────────────────────────
//
// "upper kitchen cabinets dashed as well" (same note): a 12" deep box off
// the wall face, the width of the piece, dashed and lighter, no fill -- the
// piece under it is the drawing, this is what hangs over it. Nothing over a
// tub, and never deeper than the piece it hangs over.
suite('drawUpperCabinets2D', 'the uppers are a dashed, lighter 12" box off the wall face, no fill', R => {
  const ctx = recordingCtx();
  // fixtureGeo: along 0..4, back face at 0, front at 2 -- a 24" base.
  R.drawUpperCabinets2D(ctx, toS, { kind: 'cabinet' }, null, fixtureEnv());
  expect('dashed, a plain dash and not the beam\'s dash-dot', JSON.stringify(calls(ctx, 'setLineDash')[0]), JSON.stringify([OVERHEAD_DASH]));
  expect('lighter', sets(ctx, 'globalAlpha').pop(), OVERHEAD_ALPHA);
  expect('one closed box', count(ctx, 'closePath'), 1);
  expect('stroked once', count(ctx, 'stroke'), 1);
  expect('and never filled', count(ctx, 'fill'), 0);
  expect('in the fixture ink', sets(ctx, 'strokeStyle').includes('#4a6'), true);
  expect('starting at the back face', JSON.stringify(calls(ctx, 'moveTo')[0]), JSON.stringify([toS({ x: 0, z: 0 }).x, toS({ x: 0, z: 0 }).y]));
  expect('12" deep, not the base\'s 24"', JSON.stringify(calls(ctx, 'lineTo')[1]),
    JSON.stringify([toS({ x: 4, z: UPPER_DEPTH_FT }).x, toS({ x: 4, z: UPPER_DEPTH_FT }).y]));
  // A piece on the wall's other face hangs its uppers the other way.
  const flipped = recordingCtx();
  R.drawUpperCabinets2D(flipped, toS, { kind: 'cabinet' }, null, fixtureEnv({}, { backOff: 0, frontOff: -2 }));
  expect('on the other face the box goes the other way', calls(flipped, 'lineTo')[1][1], toS({ x: 4, z: -1 }).y);
  // A shallow piece: the uppers stop at its front.
  const shallow = recordingCtx();
  R.drawUpperCabinets2D(shallow, toS, { kind: 'cabinet' }, null, fixtureEnv({}, { frontOff: 0.5 }));
  expect('never deeper than the piece', calls(shallow, 'lineTo')[1][1], toS({ x: 4, z: 0.5 }).y);
  const tub = recordingCtx();
  R.drawUpperCabinets2D(tub, toS, { kind: 'tub' }, null, fixtureEnv({}, { tub: true }));
  expect('nothing over a tub', count(tub, 'stroke'), 0);
  const gone = recordingCtx();
  R.drawUpperCabinets2D(gone, toS, { kind: 'cabinet' }, null, fixtureEnv({ fixtureGeometry: () => null }));
  expect('nothing with no geometry', count(gone, 'stroke'), 0);
});

// ── WHAT HANGS OVER THE WALLS PLAN ───────────────────────────────────────
//
// The cantilever above and the roof overhang (same note: "cantilevers,
// overhangs and uppers dashed"): plain segments, dashed, lighter, thin, in
// the ink the caller names, one path for the lot. Never closed -- a
// cantilever is the part of a loop that sticks out, not the loop.
suite('drawOverheadLines2D', 'the overhead lines are dashed, lighter, thin, open, in the caller\'s ink', R => {
  const ctx = recordingCtx();
  const segs = [{ start: { x: 0, z: 0 }, end: { x: 10, z: 0 } }, { start: { x: 10, z: 0 }, end: { x: 10, z: 2 } }];
  R.drawOverheadLines2D(ctx, toS, segs, { ink: '#0a0b0c' });
  expect('dashed, the uppers\' dash', JSON.stringify(calls(ctx, 'setLineDash')[0]), JSON.stringify([OVERHEAD_DASH]));
  expect('lighter', sets(ctx, 'globalAlpha').pop(), OVERHEAD_ALPHA);
  expect('thin', sets(ctx, 'lineWidth')[0], 1);
  expect('in the ink named', sets(ctx, 'strokeStyle').includes('#0a0b0c'), true);
  expect('one move per segment', count(ctx, 'moveTo'), 2);
  expect('one line per segment', count(ctx, 'lineTo'), 2);
  expect('never closed', count(ctx, 'closePath'), 0);
  expect('stroked once for the lot', count(ctx, 'stroke'), 1);
  expect('and never filled', count(ctx, 'fill'), 0);
  expect('the first segment lands where it was handed', JSON.stringify(calls(ctx, 'lineTo')[0]),
    JSON.stringify([toS({ x: 10, z: 0 }).x, toS({ x: 10, z: 0 }).y]));
  const none = recordingCtx();
  R.drawOverheadLines2D(none, toS, [], { ink: '#0a0b0c' });
  expect('nothing to draw, nothing stroked', count(none, 'stroke'), 0);
  const broken = recordingCtx();
  R.drawOverheadLines2D(broken, toS, [{ start: { x: 0, z: 0 } }, null], {});
  expect('a segment without both ends is skipped', count(broken, 'lineTo'), 0);
});

// THE POSTS COME WITH IT. A beam on the floor it carries, drawn over posts at
// full weight, reads as a beam on this plan that someone dimmed by mistake.
suite('drawColumn2D', 'a post below is drawn as lightly as the beam it holds', R => {
  const ctx = recordingCtx();
  R.drawColumn2D(ctx, toS, { point: { x: 4, z: 4 } }, { below: true }, structEnv());
  expect('the post is lighter', sets(ctx, 'globalAlpha').pop() < 1, true);
  const own = recordingCtx();
  R.drawColumn2D(own, toS, { point: { x: 4, z: 4 } }, {}, structEnv());
  expect('and one on this plan is not', sets(own, 'globalAlpha').length, 0);
});

suite('drawBeam2D', 'a beam with no ends is not a beam', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, { id: 2, mode: 'flush' }, {}, structEnv());
  expect('nothing is painted', painted(ctx), false);
});

// A beam label runs WITH the beam. bluejetty, 27 Sep: "the BEAMS should be
// marked PARALLEL with the beam (i noticed it marked crossing through the
// beam / that's no good)". Flat text at the midpoint lies straight across a
// north-south beam and buries it. Three things have to hold, and each one is
// checked on its own below, because a painter can get any two right and still
// draw an unreadable tag.
const NS_SPAN = { id: 3, start: { x: 0, z: 0 }, end: { x: 0, z: 10 }, mode: 'flush' };
const RL_SPAN = { id: 4, start: { x: 10, z: 0 }, end: { x: 0, z: 0 }, mode: 'flush' };

suite('drawBeam2D', 'the label turns to the beam it names', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, NS_SPAN, {}, structEnv());
  const turns = calls(ctx, 'rotate');
  expect('the text is rotated at all', turns.length, 1);
  // toS sends +z down the screen, so a north-south beam is a vertical line:
  // +90deg, flipped to -90deg so it reads up the sheet rather than down it.
  expect('to the beam angle, flipped to read left-to-right',
    turns[0][0].toFixed(4), (-Math.PI / 2).toFixed(4));
  expect('about the beam midpoint',
    JSON.stringify(calls(ctx, 'translate')[0]), '[400,350]');
});

suite('drawBeam2D', 'a beam drawn right-to-left is not written upside down', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, RL_SPAN, {}, structEnv());
  const angle = calls(ctx, 'rotate')[0][0];
  // Raw atan2 for this span is PI: rotate to that and FLUSH BEAM is drawn
  // mirrored. Every readable angle lies in [-90deg, +90deg).
  expect('the rotation is in the readable half turn',
    angle >= -Math.PI / 2 - 1e-9 && angle < Math.PI / 2, true);
  expect('and it is flat, not upside down', Math.abs(angle) < 1e-9, true);
});

suite('drawBeam2D', 'the label sits BESIDE the beam, not on it', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, NS_SPAN, {}, structEnv());
  const [text, x, y] = calls(ctx, 'fillText')[0];
  expect('it still says which kind it is', text, 'FLUSH BEAM');
  expect('centred across the span, in the rotated frame', x, 0);
  expect('and clear of the line it names', y < 0, true);
});

// ── THE JOIST CALLOUT, ONE PER BAY (Movie, 16 Oct) ──
// An arrowed span line perpendicular to the beam in every bay of the deck,
// the short form beside it. The bays are build-house joistBays' answer; the
// painter draws a line, two arrowheads and the label per bay. The heads are
// OPEN V shapes, two strokes each (jb, 25 Nov 2026: bigger, black lines).
const CALLOUT = { axis: 'z', label: 'ENGINEERED OWJ 19-1/4"',
  bays: [{ at: 8, from: 0, to: 22 }, { at: 16, from: 22, to: 30 }] };
suite('drawJoistSpans2D', 'every bay gets a line, two arrowheads and the label', R => {
  const ctx = recordingCtx();
  R.drawJoistSpans2D(ctx, toS, CALLOUT, {}, structEnv());
  expect('a line and two open heads per bay', count(ctx, 'stroke'), 6);
  expect('the heads are not filled', count(ctx, 'fill'), 0);
  expect('the label beside each', calls(ctx, 'fillText').map(c => c[0]).join('|'),
    'ENGINEERED OWJ 19-1/4"|ENGINEERED OWJ 19-1/4"');
  expect('in the structure ink', sets(ctx, 'strokeStyle').pop(), SENTINEL_COLUMN);
});
suite('drawJoistSpans2D', 'the arrow runs the joists\' way, from bearing to bearing', R => {
  const ctx = recordingCtx();
  R.drawJoistSpans2D(ctx, toS, CALLOUT, {}, structEnv());
  const [from] = calls(ctx, 'moveTo');
  const [to] = calls(ctx, 'lineTo');
  expect('an upright bay is drawn upright', from[0], to[0]);
  expect('from the wall', from[1], toS({ x: 8, z: 0 }).y);
  expect('to the beam', to[1], toS({ x: 8, z: 22 }).y);
  const level = recordingCtx();
  R.drawJoistSpans2D(level, toS, { ...CALLOUT, axis: 'x', bays: [{ at: 5, from: 0, to: 24 }] }, {}, structEnv());
  expect('a level bay is drawn level', calls(level, 'moveTo')[0][1], calls(level, 'lineTo')[0][1]);
});
suite('drawJoistSpans2D', 'a printing pass keeps the arrows and drops the label, as the beam tag does', R => {
  const ctx = recordingCtx();
  R.drawJoistSpans2D(ctx, toS, CALLOUT, {}, structEnv({ isPrinting: true }));
  expect('the lines and heads print', count(ctx, 'stroke'), 6);
  expect('and no label', count(ctx, 'fillText'), 0);
});
suite('drawJoistSpans2D', 'nothing to call out draws nothing', R => {
  const ctx = recordingCtx();
  R.drawJoistSpans2D(ctx, toS, { axis: 'z', label: 'X', bays: [] }, {}, structEnv());
  R.drawJoistSpans2D(ctx, toS, null, {}, structEnv());
  expect('no stroke', count(ctx, 'stroke'), 0);
});
// ── ONE JOIST CALLOUT, AN ITEM OF ITS OWN (jb, 25 Nov 2026) ──
// "put the text on top or bottom of the line": a shaft, two open V heads and
// the words on the side asked; the engineering mark on the other side.
const ONE_CALLOUT = { start: { x: 8, z: 0 }, end: { x: 8, z: 22 }, text: 'TJI 560 11-7/8"' };
suite('drawJoistCallout2D', 'a shaft, two open heads and the words, in the structure ink', R => {
  const ctx = recordingCtx();
  const at = R.drawJoistCallout2D(ctx, toS, ONE_CALLOUT, structEnv());
  expect('a shaft and two open heads', count(ctx, 'stroke'), 3);
  expect('nothing filled', count(ctx, 'fill'), 0);
  expect('the words', calls(ctx, 'fillText').map(c => c[0]).join('|'), 'TJI 560 11-7/8"');
  expect('in the structure ink', sets(ctx, 'strokeStyle').pop(), SENTINEL_COLUMN);
  expect('answers its screen ends', at && at.a.y === toS({ x: 8, z: 0 }).y && at.b.y === toS({ x: 8, z: 22 }).y, true);
  const own = recordingCtx();
  R.drawJoistCallout2D(own, toS, ONE_CALLOUT, structEnv(), { color: '#123456' });
  expect('a line\'s own colour wins', sets(own, 'strokeStyle').pop(), '#123456');
});
suite('drawJoistCallout2D', 'the words go above or below the arrow; the mark takes the other side', R => {
  const above = recordingCtx();
  R.drawJoistCallout2D(above, toS, ONE_CALLOUT, structEnv());
  const below = recordingCtx();
  R.drawJoistCallout2D(below, toS, { ...ONE_CALLOUT, side: 'below' }, structEnv());
  expect('above: written on the -y side', calls(above, 'fillText')[0][2] < 0, true);
  expect('below: written on the +y side', calls(below, 'fillText')[0][2] > 0, true);
  const warned = recordingCtx();
  R.drawJoistCallout2D(warned, toS, { ...ONE_CALLOUT, warn: 'ENGINEERING' }, structEnv());
  const texts = calls(warned, 'fillText');
  expect('the mark is written too', texts.map(c => c[0]).join('|'), 'TJI 560 11-7/8"|ENGINEERING');
  expect('on the other side', texts[1][2] > 0, true);
  const quiet = recordingCtx();
  R.drawJoistCallout2D(quiet, toS, ONE_CALLOUT, structEnv(), { noText: true });
  expect('noText leaves the words off', count(quiet, 'fillText'), 0);
});
suite('joistCalloutAt', 'a press on the shaft finds the callout, beside it nothing', R => {
  const hits = [{ a: { x: 0, y: 0 }, b: { x: 0, y: 100 }, seed: 'one' }];
  expect('on the shaft', R.joistCalloutAt(hits, 3, 50)?.seed, 'one');
  expect('well off it', R.joistCalloutAt(hits, 30, 50), null);
});
// ── THE TAG OPPOSITE THE STRING (Movie, 16 Oct, on the 2ND FL FLOOR LAYOUT) ──
// The FLUSH/DROPPED BEAM note and the beam's column string on OPPOSITE sides
// of the beam, and one note for a beam laid in pieces. beamTagSides reads the
// string off the dimensions and answers a side per beam; drawBeam2D's `tag`
// option draws it there.
const COL_ROW = at => ({ start: { x: 0, z: at }, end: { x: 36, z: at }, layer: 'A-DIMS-COLS' });
suite('beamTagSides', 'a string under the beam puts the tag over it, and the other way round', R => {
  expect('string at +1 across (under a level beam): tag goes -across',
    R.beamTagSides([SPAN], [COL_ROW(1)]).get(1), -1);
  expect('string at -1 across: tag goes +across',
    R.beamTagSides([SPAN], [COL_ROW(-1)]).get(1), 1);
  expect('no string: the old side, -across',
    R.beamTagSides([SPAN], []).get(1), -1);
});
suite('beamTagSides', 'only a column row on THIS line moves the tag', R => {
  expect('a row 10 ft off is not this beam\'s string',
    R.beamTagSides([SPAN], [COL_ROW(-10)]).get(1), -1);
  expect('a row on another layer is not a column string',
    R.beamTagSides([SPAN], [{ ...COL_ROW(-1), layer: 'A-DIMS-INT' }]).get(1), -1);
  expect('a row that does not overlap the beam along is not its string',
    R.beamTagSides([SPAN], [{ start: { x: 20, z: -1 }, end: { x: 30, z: -1 }, layer: 'A-DIMS-COLS' }]).get(1), -1);
  expect('an upright beam reads its string across x',
    R.beamTagSides([NS_SPAN], [{ start: { x: -1, z: 0 }, end: { x: -1, z: 10 }, layer: 'A-DIMS-COLS' }]).get(3), 1);
});
suite('beamTagSides', 'a beam laid in pieces is tagged once, on its longest piece', R => {
  const pieces = [
    { id: 11, start: { x: 0, z: 0 }, end: { x: 8, z: 0 }, mode: 'flush' },
    { id: 12, start: { x: 8, z: 0 }, end: { x: 22, z: 0 }, mode: 'flush' },
    { id: 13, start: { x: 22, z: 0 }, end: { x: 30, z: 0 }, mode: 'flush' }];
  const sides = R.beamTagSides(pieces, [COL_ROW(-1)]);
  expect('the longest piece carries the tag, on the side away from the string', sides.get(12), 1);
  expect('the first piece says nothing', sides.get(11), 0);
  expect('and the last', sides.get(13), 0);
  expect('a beam on another line keeps its own tag',
    R.beamTagSides([...pieces, { id: 14, start: { x: 0, z: 12 }, end: { x: 30, z: 12 }, mode: 'flush' }], [COL_ROW(-1)]).get(14), -1);
});
suite('drawBeam2D', 'a tag sent +across is drawn on the other side of the line', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, NS_SPAN, { tag: 1 }, structEnv());
  const [text, x, y] = calls(ctx, 'fillText')[0];
  expect('it still says which kind it is', text, 'FLUSH BEAM');
  expect('centred across the span, in the rotated frame', x, 0);
  expect('and on the +offset side of the line', y > 0, true);
  expect('hung from its top, so it clears the line', sets(ctx, 'textBaseline').pop(), 'top');
  const kept = recordingCtx();
  R.drawBeam2D(kept, toS, NS_SPAN, { tag: -1 }, structEnv());
  expect('a tag sent -across stays where it always was', calls(kept, 'fillText')[0][2] < 0, true);
});
suite('drawBeam2D', 'a piece told to say nothing draws the beam and no tag', R => {
  const ctx = recordingCtx();
  R.drawBeam2D(ctx, toS, SPAN, { tag: 0 }, structEnv());
  expect('the line is drawn', count(ctx, 'stroke'), 1);
  expect('and no label', count(ctx, 'fillText'), 0);
});

// ── THE DOOR BUCKS (Movie, 16 Oct) ──
// A door's width plus 2" a side across the concrete: the hatch knocked out
// to the paper, the slab poured through, the ends and the outside face in
// ink, the inside face -- below the slab -- lighter.
const BUCK = { id: 'buck:1', centre: { x: 10, z: 20 }, along: { x: 1, z: 0 }, across: { x: 0, z: 1 },
  halfLen: 8 + 2 / 12, startOff: 0, endOff: 8 / 12, insideFace: 'end' };
const buckEnv = (over = {}) => ({ paperColor: '#fffffe', slabFill: '#aabbcc', wallInk: '#010203', belowAlpha: 0.4, ...over });
// ── FLUSH / DROPPED PER SPAN, AND THE BEAM POCKETS (jb, 19 Nov 2026) ──────
suite('beamSpans', 'a beam is cut into spans at the columns on it', R => {
  const spans = R.beamSpans([SPAN], [{ point: { x: 4, z: 0 } }, { point: { x: 7, z: 0.1 } }, { point: { x: 5, z: 3 } }]);
  expect('three spans, the post off the line ignored', spans.map(s => `${s.start.x}-${s.end.x}`).join(','), '0-4,4-7,7-10');
  expect('each carries its piece and mode', spans.every(s => s.beam === SPAN && s.mode === 'flush'), true);
  expect('a dropped piece makes dropped spans', R.beamSpans([{ ...SPAN, mode: 'dropped' }], [])[0].mode, 'dropped');
});
suite('drawBeamSpanTags2D', 'each span says FLUSH or DROPPED, opposite the name', R => {
  const ctx = recordingCtx();
  const spans = R.beamSpans([SPAN, { ...SPAN, id: 2, start: { x: 10, z: 0 }, end: { x: 20, z: 0 }, mode: 'dropped' }], []);
  const hits = R.drawBeamSpanTags2D(ctx, toS, spans, { tags: new Map([[1, -1]]) }, structEnv());
  expect('one tag a span', calls(ctx, 'fillText').map(c => c[0]).join(','), 'FLUSH,DROPPED');
  expect('under the line, the name being over it', calls(ctx, 'fillText')[0][2] > 0, true);
  expect('a place to click each', hits.length, 2);
  const flipped = recordingCtx();
  R.drawBeamSpanTags2D(flipped, toS, spans, { tags: new Map([[1, 1]]) }, structEnv());
  expect('over the line when the name is under it', calls(flipped, 'fillText')[0][2] < 0, true);
  const printing = recordingCtx();
  R.drawBeamSpanTags2D(printing, toS, spans, {}, structEnv({ isPrinting: true }));
  expect('a printing pass writes none', count(printing, 'fillText'), 0);
});
// jb, 17 Dec 2026: "the text for FLUSH BEAM etc changes size as i zoom in
// and out". The letters took the sheet's ink scale; the gap to the line did
// not, so the words walked onto the line zooming in and off it zooming out.
suite('beam tag gap', 'the name and the span tags stand off the line at the ink scale', R => {
  const at = inkScale => {
    const ctx = recordingCtx();
    const env = structEnv(inkScale ? { inkScale } : {});
    R.drawBeam2D(ctx, toS, SPAN, { spanTags: true }, env);
    const tags = recordingCtx();
    const hits = R.drawBeamSpanTags2D(tags, toS, R.beamSpans([SPAN], []), {}, env);
    return { name: calls(ctx, 'fillText')[0][2], tag: calls(tags, 'fillText')[0][2], hit: hits[0].y1 - hits[0].y0 };
  };
  const one = at(null), two = at(2), half = at(0.5);
  expect('no ink scale: the 5px of old', `${one.name},${one.tag}`, '-5,5');
  expect('twice the zoom, twice the gap', `${two.name},${two.tag}`, '-10,10');
  expect('half the zoom, half the gap', `${half.name},${half.tag}`, '-2.5,2.5');
  expect('the click box grows with it', two.hit, one.hit * 2);
});
suite('beamSpanRuns', 'touching spans of one mode on one line share one tag, never across a column', R => {
  const ctx = recordingCtx();
  const pieces = [{ ...SPAN, end: { x: 4, z: 0 } }, { ...SPAN, id: 2, start: { x: 4, z: 0 }, end: { x: 7, z: 0 } }, { ...SPAN, id: 3, start: { x: 7, z: 0 } }];
  const hits = R.drawBeamSpanTags2D(ctx, toS, R.beamSpans(pieces, []), {}, structEnv());
  expect('one tag for the beam', calls(ctx, 'fillText').map(c => c[0]).join(','), 'FLUSH');
  expect('its hit carries all three pieces', hits.length === 1 && hits[0].span.spans.length, 3);
  expect('and runs the whole beam', `${hits[0].span.start.x}-${hits[0].span.end.x}`, '0-10');
  // jb, 14 Dec 2026: "marked btween columns (2 seperate beams)".
  const cols = recordingCtx();
  const posted = R.drawBeamSpanTags2D(cols, toS, R.beamSpans([SPAN], [{ point: { x: 4, z: 0 } }, { point: { x: 7, z: 0 } }]), {}, structEnv());
  expect('a tag per span between columns', calls(cols, 'fillText').map(c => c[0]).join(','), 'FLUSH,FLUSH,FLUSH');
  expect('each its own span', posted.map(h => `${h.span.start.x}-${h.span.end.x}`).join(','), '0-4,4-7,7-10');
  const joint = recordingCtx();
  R.drawBeamSpanTags2D(joint, toS, R.beamSpans(pieces.slice(0, 2), [{ point: { x: 4, z: 0 } }]), {}, structEnv());
  expect('a column at a joint ends the run there', count(joint, 'fillText'), 2);
});
suite('spanTagAt', 'a click on a tag finds its span, a click beside it nothing', R => {
  const ctx = recordingCtx();
  // Two spans of one mode share a tag (jb, 25 Nov 2026: "once per beam"), so
  // the dropped second piece is what keeps a tag of its own here.
  const spans = R.beamSpans([{ ...SPAN, end: { x: 5, z: 0 } }, { ...SPAN, id: 2, start: { x: 5, z: 0 }, mode: 'dropped' }], []);
  const hits = R.drawBeamSpanTags2D(ctx, toS, spans, {}, structEnv());
  const second = hits[1];
  const on = R.spanTagAt(hits, second.cx, second.cy + (second.y0 + second.y1) / 2);
  expect('the second span', on && on.span.start.x, 5);
  expect('nothing far off', R.spanTagAt(hits, second.cx, second.cy + 60), null);
});
suite('drawBeamPockets2D', 'a pocket knocks out the concrete and draws its three cut edges', R => {
  const ctx = recordingCtx();
  const pocket = { corners: [{ x: 0.667, z: -0.333 }, { x: 0.333, z: -0.333 }, { x: 0.333, z: 0.333 }, { x: 0.667, z: 0.333 }] };
  R.drawBeamPockets2D(ctx, toS, [pocket], buckEnv());
  expect('paper then slab', sets(ctx, 'fillStyle').slice(0, 2).join(','), '#fffffe,#aabbcc');
  expect('three edges, one stroke, open to the basement', calls(ctx, 'lineTo').length, 3 + 3);
  expect('in the wall\'s ink', sets(ctx, 'strokeStyle').pop(), '#010203');
  const none = recordingCtx();
  R.drawBeamPockets2D(none, toS, [], buckEnv());
  expect('no pockets, no ink', count(none, 'stroke'), 0);
});
suite('drawDoorBucks2D', 'the hatch is knocked out to the paper and the slab poured through', R => {
  const ctx = recordingCtx();
  R.drawDoorBucks2D(ctx, toS, [BUCK], buckEnv());
  expect('two fills: paper, then slab', count(ctx, 'fill'), 2);
  const fills = sets(ctx, 'fillStyle');
  expect('the paper first', fills[0], '#fffffe');
  expect('the slab over it', fills[1], '#aabbcc');
  expect('four lines: two ends, two faces', count(ctx, 'stroke'), 4);
  expect('in the wall\'s ink', sets(ctx, 'strokeStyle').pop(), '#010203');
});
suite('drawDoorBucks2D', 'the inside face is the lighter line, below the slab', R => {
  const ctx = recordingCtx();
  R.drawDoorBucks2D(ctx, toS, [BUCK], buckEnv());
  expect('one stroke goes lighter', sets(ctx, 'globalAlpha').some(a => Math.abs(a - 0.4) < 0.01), true);
  // THE LIGHTER LINE IS THE LAST STROKE, and it runs along the END face
  // (across = +z, so the end face is at z 20 + 8/12).
  const tape = ctx.tape;
  const lastStroke = tape.map((e, i) => (e.op === 'stroke' ? i : -1)).filter(i => i >= 0).pop();
  const before = tape.slice(0, lastStroke).reverse();
  const lineTo = before.find(e => e.op === 'lineTo');
  const endY = toS({ x: 0, z: 20 + 8 / 12 }).y;
  expect('on the end face', Math.abs(lineTo.args[1] - endY) < 0.01, true);
  const flipped = recordingCtx();
  R.drawDoorBucks2D(flipped, toS, [{ ...BUCK, insideFace: 'start' }], buckEnv());
  const t2 = flipped.tape;
  const last2 = t2.map((e, i) => (e.op === 'stroke' ? i : -1)).filter(i => i >= 0).pop();
  const line2 = t2.slice(0, last2).reverse().find(e => e.op === 'lineTo');
  expect('and on the start face when the garage is that way', Math.abs(line2.args[1] - toS({ x: 0, z: 20 }).y) < 0.01, true);
});
suite('drawDoorBucks2D', 'no bucks, nothing drawn', R => {
  const ctx = recordingCtx();
  R.drawDoorBucks2D(ctx, toS, [], buckEnv());
  R.drawDoorBucks2D(ctx, toS, null, buckEnv());
  expect('no fill and no stroke', count(ctx, 'fill') + count(ctx, 'stroke'), 0);
});

suite('labelAlongLine2D', 'the helper the window tags will share', R => {
  const ctx = recordingCtx();
  // offset 0 is the dimension-string case: the text sits ON the line, with a
  // plate behind it so the line does not run through the glyphs.
  R.labelAlongLine2D(ctx, { x: 0, y: 0 }, { x: 100, y: 0 }, "12'-0\"",
    { font: '600 11px sans-serif', color: '#123456', background: '#ffffff', offset: 0 });
  expect('the caller font is applied', sets(ctx, 'font').includes('600 11px sans-serif'), true);
  expect('a plate is drawn behind it', count(ctx, 'fillRect'), 1);
  expect('the text is written last, in the caller colour',
    sets(ctx, 'fillStyle').pop(), '#123456');
  expect('on the line, not beside it', calls(ctx, 'fillText')[0][2], -0);
  expect('and the transform is put back', count(ctx, 'restore'), 1);
});

suite('labelAlongLine2D', 'an empty label paints nothing at all', R => {
  const ctx = recordingCtx();
  R.labelAlongLine2D(ctx, { x: 0, y: 0 }, { x: 100, y: 50 }, '', { color: '#123456' });
  expect('nothing is painted', painted(ctx), false);
  expect('and the transform was never touched', count(ctx, 'rotate'), 0);
});

suite('drawColumn2D', 'a telepost is a square with a centre cross', R => {
  const ctx = recordingCtx();
  R.drawColumn2D(ctx, toS, { id: 1, point: { x: 0, z: 0 } }, {}, structEnv());
  expect('drawn in the skin colour', sets(ctx, 'strokeStyle').includes(SENTINEL_COLUMN), true);
  expect('and not in the old page ink that vanishes on night',
    sets(ctx, 'strokeStyle').map(String).some(v => v.includes('1d1f20')), false);
  expect('a rectangle, not a circle', count(ctx, 'rect') > 0 && count(ctx, 'arc') === 0, true);
  // The cross is two strokes past the body on both axes: four moveTo/lineTo
  // pairs in total, two of them the cross.
  expect('the centre cross is drawn', count(ctx, 'moveTo') >= 2, true);
});

suite('drawColumn2D', 'a pile is a circle at its own diameter, and carries its label', R => {
  const ctx = recordingCtx();
  R.drawColumn2D(ctx, toS, { id: 2, point: { x: 0, z: 0 } },
    { footing: { pile: true, sizeIn: 12, label: 'PILE 12' } }, structEnv());
  expect('a circle, not a square', count(ctx, 'arc') > 0 && count(ctx, 'rect') === 0, true);
  expect('labelled with its footing', calls(ctx, 'fillText')[0][0], 'PILE 12');
});

suite('drawColumn2D', 'centreOnly keeps the cross and drops the body', R => {
  const ctx = recordingCtx();
  R.drawColumn2D(ctx, toS, { id: 3, point: { x: 0, z: 0 } }, { centreOnly: true }, structEnv());
  expect('no body', count(ctx, 'rect') + count(ctx, 'arc'), 0);
  expect('but the cross the drafter aligns to is still there', count(ctx, 'stroke') > 0, true);
});

// ── drawPadGroup2D and drawOpeningAbove2D ──
//
// Two dashed rectangles that land on the SAME plan, which is the whole reason
// they are checked together: a pad is buried concrete and an opening is a hole
// overhead, and at one weight and one dash a drafter cannot tell them apart.
// Every check below is written so a painter that drew the OTHER one's line
// type fails it.
//
// Movie, 25 Sep: "we have beam and columns, but no footing, we will need
// footings below the columns", and "uses a line with short dashes and gaps
// with a med-lightweight pen draw where the openings in the floor ABOVE are
// located".
// ITS OWN SENTINEL rather than borrowing SENTINEL_TAG from the suite below.
// Borrowing worked -- suite callbacks run after the whole file evaluates, so
// the later const was initialised by the time they read it -- and working by
// luck is the thing this file spends its comments warning about. A reader
// moving either section would break it with no warning at all.
const SENTINEL_ABOVE = '#00cc88';
const PAD_GROUP = { minX: -1.5, maxX: 1.5, minZ: -1.5, maxZ: 1.5, columns: [{ id: 1 }] };
const HOLE = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 9 }, { x: 0, z: 9 }];

suite('drawPadGroup2D', 'a pad is a dashed rectangle in the column ink', R => {
  const ctx = recordingCtx();
  R.drawPadGroup2D(ctx, toS, PAD_GROUP, {}, structEnv());
  expect('a rectangle is stroked', count(ctx, 'strokeRect') > 0, true);
  expect('in the caller-s column ink',
    sets(ctx, 'strokeStyle').includes(SENTINEL_COLUMN), true);
  // DASHED BECAUSE IT IS BURIED, and at the pad's own 5/4 -- not the hole's
  // 3/3. A painter that used the opening's dash would pass a bare "is it
  // dashed" check and draw the wrong thing.
  expect('dashed at the pad-s own length',
    JSON.stringify(calls(ctx, 'setLineDash')[0]), '[[5,4]]');
  expect('and the dash is put back, so the next painter starts clean',
    JSON.stringify(calls(ctx, 'setLineDash').at(-1)), '[[]]');
});

suite('drawPadGroup2D', 'it wears the label the caller resolved', R => {
  const ctx = recordingCtx();
  R.drawPadGroup2D(ctx, toS, PAD_GROUP, { label: 'TYP 36×36 PAD' }, structEnv());
  expect('the label is written', calls(ctx, 'fillText')[0][0], 'TYP 36×36 PAD');
  // NO LABEL IS NOT A DEFAULT LABEL. Which schedule row a group refers to is
  // the page's answer -- a combined pour has no row at all -- so a painter
  // that invented one would put a reference on concrete that has none.
  const bare = recordingCtx();
  R.drawPadGroup2D(bare, toS, PAD_GROUP, {}, structEnv());
  expect('and nothing is written without one', count(bare, 'fillText'), 0);
});

suite('drawPadGroup2D', 'a printing pass keeps the pad and drops the label', R => {
  const ctx = recordingCtx();
  R.drawPadGroup2D(ctx, toS, PAD_GROUP, { label: 'TYP 36×36 PAD' },
    structEnv({ isPrinting: true }));
  expect('the rectangle survives', count(ctx, 'strokeRect') > 0, true);
  expect('but nothing is written', count(ctx, 'fillText'), 0);
});

suite('drawPadGroup2D', 'a group with no bounds is not a pad', R => {
  const ctx = recordingCtx();
  R.drawPadGroup2D(ctx, toS, { columns: [] }, {}, structEnv());
  expect('nothing is painted', painted(ctx), false);
  R.drawPadGroup2D(ctx, toS, null, {}, structEnv());
  expect('and neither is nothing', painted(ctx), false);
});

suite('drawOpeningAbove2D', 'a hole overhead is a short-dashed closed ring', R => {
  const ctx = recordingCtx();
  R.drawOpeningAbove2D(ctx, toS, HOLE, {}, structEnv({ openingAboveColor: SENTINEL_ABOVE }));
  // SHORTER THAN THE PAD'S, which is the distinction this pair exists to keep.
  expect('dashed at the opening-s own length',
    JSON.stringify(calls(ctx, 'setLineDash')[0]), '[[3,3]]');
  expect('and it closes, because a hole is a ring', count(ctx, 'closePath') > 0, true);
  expect('in the ink the caller named',
    sets(ctx, 'strokeStyle').includes(SENTINEL_ABOVE), true);
});

suite('drawOpeningAbove2D', 'it is lighter than the structure it lies over', R => {
  const ctx = recordingCtx();
  R.drawOpeningAbove2D(ctx, toS, HOLE, {}, structEnv({ openingAboveColor: SENTINEL_ABOVE }));
  const pad = recordingCtx();
  R.drawPadGroup2D(pad, toS, PAD_GROUP, {}, structEnv());
  // THE MED-LIGHTWEIGHT PEN Movie asked for, measured against the pad rather
  // than against a number: "lighter" is a relationship, and a check on the
  // absolute width would pass the day both got heavier together.
  expect('a thinner pen than the pad-s',
    sets(ctx, 'lineWidth').some(w => w < Math.max(...sets(pad, 'lineWidth'))), true);
  expect('and faded, so it reads as context',
    sets(ctx, 'globalAlpha').some(a => a < 1), true);
});

suite('drawOpeningAbove2D', 'it falls back to the column ink when given none', R => {
  // The page names the stair's colour; a caller that does not gets the
  // structural ink rather than nothing, because an unpainted hole is worse
  // than one in the wrong colour.
  const ctx = recordingCtx();
  R.drawOpeningAbove2D(ctx, toS, HOLE, {}, structEnv());
  expect('stroked in the column ink',
    sets(ctx, 'strokeStyle').includes(SENTINEL_COLUMN), true);
});

suite('drawOpeningAbove2D', 'fewer than three corners is not an opening', R => {
  const ctx = recordingCtx();
  R.drawOpeningAbove2D(ctx, toS, [{ x: 0, z: 0 }, { x: 1, z: 1 }], {}, structEnv());
  expect('two points enclose nothing', painted(ctx), false);
  R.drawOpeningAbove2D(ctx, toS, [], {}, structEnv());
  expect('and neither does an empty list', painted(ctx), false);
  // A corner that is not numbers is dropped rather than drawn to NaN, which
  // canvas accepts silently and paints as a gap in the ring.
  R.drawOpeningAbove2D(ctx, toS,
    [{ x: 0, z: 0 }, { x: NaN, z: 0 }, { x: 1, z: 1 }], {}, structEnv());
  expect('a NaN corner leaves too few to enclose anything', painted(ctx), false);
});

// ── drawCeilingMarks2D (jb, 29 Nov 2026: trays and vaults) ──
const CEIL_MARK = (dotted, band) => ({ id: 't', ring: [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 8 }, { x: 0, z: 8 }],
  band: band ? [{ x: -2, z: -2 }, { x: 12, z: -2 }, { x: 12, z: 10 }, { x: -2, z: 10 }] : null,
  kind: 'tray', dotted, lines: ['TRAY CEILING', 'RAISED 1\'-0"'], at: { x: 5, z: 4 } });

suite('drawCeilingMarks2D', 'dotted on the floor and roof plans, solid on the CEILING plan', R => {
  const dotted = recordingCtx();
  R.drawCeilingMarks2D(dotted, toS, [CEIL_MARK(true, false)], {}, { shapeColor: SENTINEL_ABOVE });
  expect('the outline is dotted', calls(dotted, 'setLineDash').some(a => (a[0] || []).length === 2 && a[0][0] < a[0][1]), true);
  expect('in the ink the caller named', sets(dotted, 'strokeStyle').includes(SENTINEL_ABOVE), true);
  const solid = recordingCtx();
  R.drawCeilingMarks2D(solid, toS, [CEIL_MARK(false, false)], {}, {});
  expect('a solid outline sets no dash before it strokes', JSON.stringify(calls(solid, 'setLineDash')[0]), '[[]]');
});

suite('drawCeilingMarks2D', 'the tag is written, and only when asked', R => {
  const ctx = recordingCtx();
  R.drawCeilingMarks2D(ctx, toS, [CEIL_MARK(true, false)], {}, {});
  expect('both lines of the tag', calls(ctx, 'fillText').map(a => a[0]).join(' / '), 'TRAY CEILING / RAISED 1\'-0"');
  const bare = recordingCtx();
  R.drawCeilingMarks2D(bare, toS, [CEIL_MARK(true, false)], { tags: false }, {});
  expect('no tag when tags are off', count(bare, 'fillText'), 0);
});

suite('drawCeilingMarks2D', 'a dropped tray strokes its band too', R => {
  const one = recordingCtx();
  R.drawCeilingMarks2D(one, toS, [CEIL_MARK(true, false)], { tags: false }, {});
  const two = recordingCtx();
  R.drawCeilingMarks2D(two, toS, [CEIL_MARK(true, true)], { tags: false }, {});
  expect('one more ring stroked', count(two, 'stroke') - count(one, 'stroke'), 1);
});

suite('drawCeilingMarks2D', 'nothing to mark paints nothing', R => {
  const ctx = recordingCtx();
  R.drawCeilingMarks2D(ctx, toS, [], {}, {});
  R.drawCeilingMarks2D(ctx, toS, null, {}, {});
  R.drawCeilingMarks2D(ctx, toS, [{ ring: [{ x: 0, z: 0 }, { x: 1, z: 1 }] }], {}, {});
  expect('no ring under three corners', painted(ctx), false);
});

// ── drawRoomTag2D ──
// The painter MODEL.dc.html held locally until 21 Sep. What kept it there was
// that it recorded its own hit boxes onto the page as it drew; it now RETURNS
// them, so the first check below is really a check that a second caller could
// exist at all.
const SENTINEL_TAG = '#00cc88';
const tagEnv = over => ({
  color: SENTINEL_TAG,
  isPrinting: false,
  suffixFor: () => '',
  areaFor: () => '',
  ...over,
});

suite('drawRoomTag2D', 'a tag is its name, in the caller-s ink', R => {
  const ctx = recordingCtx();
  R.drawRoomTag2D(ctx, toS, { name: 'BED 2', at: { x: 0, z: 0 } }, {}, tagEnv());
  expect('the name is painted', calls(ctx, 'fillText').map(a => a[0]).join('|'), 'BED 2');
  expect('in the ink the caller passed, not a literal',
    sets(ctx, 'fillStyle').includes(SENTINEL_TAG), true);
});

suite('drawRoomTag2D', 'it hands back the box it painted, for an editor to keep', R => {
  const ctx = recordingCtx();
  const hit = R.drawRoomTag2D(ctx, toS, { name: 'KITCHEN', at: { x: 1, z: 2 } }, {}, tagEnv());
  // THE RETURN IS THE WHOLE REASON THIS PAINTER COULD MOVE. A painter that
  // wrote its hits onto the page could not be lent to a sheet.
  expect('a box comes back', !!hit && typeof hit.w === 'number', true);
  expect('carrying the tag it was drawn for', hit.tag.name, 'KITCHEN');
  expect('placed where the transform put it', hit.x, toS({ x: 1, z: 2 }).x);
});

suite('drawRoomTag2D', 'an area is drawn under the name when the caller supplies one', R => {
  const bare = recordingCtx();
  R.drawRoomTag2D(bare, toS, { name: 'DEN', at: { x: 0, z: 0 } }, {}, tagEnv());
  const withArea = recordingCtx();
  R.drawRoomTag2D(withArea, toS, { name: 'DEN', at: { x: 0, z: 0 } }, {},
    tagEnv({ areaFor: () => '120 SQ FT' }));
  // WHICH TAGS GET AN AREA IS THE CALLER-S POLICY, not this painter-s, so the
  // env hands back a string or nothing and the painter draws what it is given.
  expect('the name alone is one string', count(bare, 'fillText'), 1);
  expect('the area is a second', calls(withArea, 'fillText').map(a => a[0]).join('|'),
    'DEN|120 SQ FT');
});

// THE LINES UNDER THE NAME (Movie, 23 Oct): the size the caller hands over,
// and the AREA a shaped tag measures for itself, unless its switch is off.
suite('roomTagLines', 'the size the caller gives, then the shape-s own area', R => {
  const square = [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 3 }, { x: 0, z: 3 }];
  expect('a bare tag has no lines', R.roomTagLines({ name: 'DEN', at: { x: 0, z: 0 } }, tagEnv()).join('|'), '');
  expect('the size alone', R.roomTagLines({ name: 'DEN', at: { x: 0, z: 0 } }, tagEnv({ areaFor: () => '12X10' })).join('|'), '12X10');
  expect('a shape adds its area, in the caller-s words',
    R.roomTagLines({ name: 'DEN', at: { x: 0, z: 0 }, points: square }, tagEnv({ areaFor: () => '12X10', areaLabel: sqFt => `${sqFt} SQUARE FEET` })).join('|'),
    '12X10|9 SQUARE FEET');
  expect('or in its own when the caller has none',
    R.roomTagLines({ name: 'DEN', at: { x: 0, z: 0 }, points: square }, tagEnv()).join('|'), '9 SQ FT');
  expect('and none with the switch off',
    R.roomTagLines({ name: 'DEN', at: { x: 0, z: 0 }, points: square, areaShown: false }, tagEnv()).join('|'), '');
  expect('two corners are no shape', R.roomTagLines({ name: 'DEN', at: { x: 0, z: 0 }, points: square.slice(0, 2) }, tagEnv()).join('|'), '');
});

// THE LEADER (jb, 10 Nov 2026): a tag set down outside its own loop runs a
// line from its text's near edge to the nearest point of the loop's edge;
// inside the loop, or with no loop, there is none to draw.
suite('roomTagLeader', 'from the text-s edge to the nearest point of the loop, only when the tag is outside', R => {
  const square = [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 3 }, { x: 0, z: 3 }];
  const toS = p => ({ x: p.x * 10, y: p.z * 10 });
  const box = { x: 80, y: 10, w: 20, h: 10 };
  expect('a bare tag has no leader', R.roomTagLeader({ name: 'DEN', at: { x: 8, z: 1.5 } }, toS, box), null);
  expect('inside its loop, none', R.roomTagLeader({ name: 'DEN', at: { x: 1.5, z: 1.5 }, points: square }, toS, { x: 15, y: 10, w: 20, h: 10 }), null);
  const out = R.roomTagLeader({ name: 'DEN', at: { x: 8, z: 1.5 }, points: square }, toS, box);
  expect('outside, the leader lands on the nearest edge point', out && `${out.to.x},${out.to.y}`, '30,15');
  expect('and leaves the text at its near side', out && `${Math.round(out.from.x)}`, '67');
  const diag = R.roomTagLeader({ name: 'DEN', at: { x: 6, z: -3 }, points: square }, toS, { x: 60, y: -35, w: 20, h: 10 });
  expect('off a corner, the corner is the nearest point', diag && `${diag.to.x},${diag.to.y}`, '30,0');
});

suite('drawRoomTag2D', 'a shaped tag-s area is a line under the name', R => {
  const ctx = recordingCtx();
  R.drawRoomTag2D(ctx, toS, { name: 'DEN', at: { x: 0, z: 0 }, points: [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 5 }, { x: 0, z: 5 }] }, {}, tagEnv());
  expect('name, then area', calls(ctx, 'fillText').map(a => a[0]).join('|'), 'DEN|20 SQ FT');
});

// THE TAG'S LOOK (jb, 11 Nov 2026): the note's properties on a room tag.
suite('roomTagMetrics', 'a sized tag is lettered in feet and a turned one reports its turned box', R => {
  const ctx = recordingCtx();
  const toS10 = p => ({ x: p.x * 10, y: p.z * 10 });
  const screen = R.roomTagMetrics(ctx, toS10({ x: 0, z: 0 }), { name: 'DEN', at: { x: 0, z: 0 } }, tagEnv(), 10);
  expect('no height: the 13px screen tag', screen.namePx, 13);
  const sized = R.roomTagMetrics(ctx, toS10({ x: 0, z: 0 }), { name: 'DEN', at: { x: 0, z: 0 }, heightFt: 2 }, tagEnv(), 10);
  expect('2 ft tall at 10 px a foot is a 28px em', Math.round(sized.namePx), 28);
  expect('the area line scales with it', sized.subPx > 13, true);
  const flat = R.roomTagMetrics(ctx, { x: 0, y: 0 }, { name: 'DEN', at: { x: 0, z: 0 } }, tagEnv(), 10);
  const turned = R.roomTagMetrics(ctx, { x: 0, y: 0 }, { name: 'DEN', at: { x: 0, z: 0 }, rot: Math.PI / 2 }, tagEnv(), 10);
  expect('turned a quarter, the box stands on end', Math.round(turned.right - turned.left), Math.round(flat.bottomY - flat.topY));
  expect('and is as tall as the flat one was wide', Math.round(turned.bottomY - turned.topY), Math.round(flat.right - flat.left));
});

suite('roomTagBox2D', 'the box a page hit-tests by is the box the painter reports', R => {
  const ctx = recordingCtx();
  const tag = { name: 'KITCHEN', at: { x: 1, z: 2 }, points: [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 5 }, { x: 0, z: 5 }] };
  const box = R.roomTagBox2D(ctx, toS, tag, tagEnv(), 10);
  const hit = R.drawRoomTag2D(recordingCtx(), toS, tag, { pxPerFt: 10 }, tagEnv());
  expect('same left', box.left, hit.left);
  expect('same bottom', box.bottom, hit.bottom);
  expect('the box holds the point', box.top <= toS(tag.at).y && box.bottom >= toS(tag.at).y, true);
});

suite('drawRoomTag2D', 'NO POINTER leaves the leader off; ARROW puts a head where the dot was', R => {
  const square = [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 3 }, { x: 0, z: 3 }];
  const out = over => ({ name: 'DEN', at: { x: 8, z: 1.5 }, points: square, ...over });
  const dot = recordingCtx();
  R.drawRoomTag2D(dot, toS, out(), {}, tagEnv());
  expect('a dot by default', calls(dot, 'arc').length, 1);
  const none = recordingCtx();
  R.drawRoomTag2D(none, toS, out({ end: 'none' }), {}, tagEnv());
  expect('NO POINTER: no line', calls(none, 'stroke').length, 0);
  expect('and no dot', calls(none, 'arc').length, 0);
  const arrow = recordingCtx();
  R.drawRoomTag2D(arrow, toS, out({ end: 'arrow' }), {}, tagEnv());
  expect('ARROW: a head, no dot', `${calls(arrow, 'closePath').length}/${calls(arrow, 'arc').length}`, '1/0');
  const dashed = recordingCtx();
  R.drawRoomTag2D(dashed, toS, out({ style: 'dashed', weight: 5 }), {}, tagEnv());
  expect('the leader takes the LINE style', calls(dashed, 'setLineDash').some(a => a[0] && a[0].length > 0), true);
  const boxed = recordingCtx();
  R.drawRoomTag2D(boxed, toS, out({ outline: true, fill: true }), {}, tagEnv({ fillColor: '#ffffff' }));
  expect('BORDER + MASK: a rect, filled and stroked', `${calls(boxed, 'rect').length}/${calls(boxed, 'fill').length}`, '1/2');
});

// THE ROOM-S SHAPE AND ITS FLOORING (Movie, 23 Oct). A 6 x 9 room at 10 px
// a foot: the loop, and inside it the finish the tag lays.
const ROOM_6x9 = [{ x: 2, z: 2 }, { x: 8, z: 2 }, { x: 8, z: 11 }, { x: 2, z: 11 }];
const shapeTag = over => ({ name: 'WC', at: { x: 5, z: 6 }, points: ROOM_6x9, ...over });
suite('drawRoomShape2D', 'a bare shape is a dashed desk mark that never prints', R => {
  const ctx = recordingCtx();
  R.drawRoomShape2D(ctx, toS, shapeTag(), {}, tagEnv());
  expect('dashed', calls(ctx, 'setLineDash').some(a => Array.isArray(a[0]) && a[0].length === 2), true);
  expect('no clip, nothing laid inside', count(ctx, 'clip'), 0);
  expect('one loop, four corners', count(ctx, 'lineTo'), 3);
  const paper = recordingCtx();
  R.drawRoomShape2D(paper, toS, shapeTag(), {}, tagEnv({ isPrinting: true }));
  expect('nothing on paper', paper.tape.length, 0);
  const none = recordingCtx();
  R.drawRoomShape2D(none, toS, shapeTag({ points: ROOM_6x9.slice(0, 2) }), {}, tagEnv());
  expect('and nothing for two corners', none.tape.length, 0);
});

suite('drawRoomShape2D', 'tile is a foot grid clipped to the loop; boards run the long way; carpet is a wash', R => {
  const tile = recordingCtx();
  R.drawRoomShape2D(tile, toS, shapeTag({ flooring: { type: 'tile' } }), {}, tagEnv());
  expect('clipped to the loop', count(tile, 'clip'), 1);
  // Joints at 0..9 along the 9' side and 0..6 across it: 10 + 7 lines, after
  // the two traced loops' own moveTo.
  expect('10 + 7 joints', count(tile, 'moveTo') - 2, 17);
  expect('the edge is the loop, traced again after the joints',
    calls(tile, 'moveTo')[calls(tile, 'moveTo').length - 1].join(','), `${toS(ROOM_6x9[0]).x},${toS(ROOM_6x9[0]).y}`);
  expect('and it prints', (() => { const paper = recordingCtx(); R.drawRoomShape2D(paper, toS, shapeTag({ flooring: { type: 'tile' } }), {}, tagEnv({ isPrinting: true })); return count(paper, 'clip'); })(), 1);
  // Boards 3" wide along the 9' side: lines every 1/4' across the 6' width,
  // 0..6 inclusive, and none across the boards. At 20 px a foot: at 10 the
  // joints are 2.5 px apart and the scale gate makes them a wash.
  const toS20 = p => ({ x: 400 + (p.x || 0) * 20, y: 300 + (p.z || 0) * 20 });
  const boards = recordingCtx();
  R.drawRoomShape2D(boards, toS20, shapeTag({ flooring: { type: 'hardwood' } }), {}, tagEnv());
  expect('25 board lines', count(boards, 'moveTo') - 2, 25);
  const fine = recordingCtx();
  R.drawRoomShape2D(fine, toS, shapeTag({ flooring: { type: 'hardwood' } }), {}, tagEnv());
  expect('and a wash where they would be under 4 px apart', count(fine, 'moveTo'), 2);
  const carpet = recordingCtx();
  R.drawRoomShape2D(carpet, toS, shapeTag({ flooring: { type: 'carpet' } }), {}, tagEnv());
  expect('a wash and no joints', count(carpet, 'fill') === 1 && count(carpet, 'moveTo') === 2, true);
});

suite('drawRoomTag2D', 'the WC suffix rides the name rather than being a second string', R => {
  const ctx = recordingCtx();
  R.drawRoomTag2D(ctx, toS, { name: 'WC', at: { x: 0, z: 0 } }, {},
    tagEnv({ suffixFor: () => ' 3PC' }));
  expect('one string, suffix included', calls(ctx, 'fillText').map(a => a[0]).join('|'), 'WC 3PC');
});

suite('drawRoomTag2D', 'UNDER MIN is desk furniture and never prints', R => {
  const screen = recordingCtx();
  R.drawRoomTag2D(screen, toS, { name: 'BED 3', at: { x: 0, z: 0 }, underMin: true }, {}, tagEnv());
  const sheet = recordingCtx();
  R.drawRoomTag2D(sheet, toS, { name: 'BED 3', at: { x: 0, z: 0 }, underMin: true }, {},
    tagEnv({ isPrinting: true }));
  // A compliance nag belongs to the drafter, not to the sheet that goes to site.
  expect('the drafter is warned', calls(screen, 'fillText').map(a => a[0]).join('|'),
    'BED 3|UNDER MIN');
  expect('the sheet is not', calls(sheet, 'fillText').map(a => a[0]).join('|'), 'BED 3');
});

// ── drawShape2D ──
const shapeEnv = over => ({
  shapeColor: '#3f8f7a', isPrinting: false,
  flooringTypes: [{ id: 'oak', label: 'Oak' }],
  outlineAreaSqFt: () => 240,
  areaLabel: sqft => `${sqft} sq ft`,
  ...over,
});
const TRI = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }];

// THE PREVIEW AND THE COMMITTED SHAPE ARE THE SAME COLOUR.
//
// They were not. The committed stroke read env.shapeColor; the preview stroke
// and both washes were rgba(63,143,122,...) -- #3f8f7a, which is draw-shape's
// NIGHT value -- so on the day page a shape was drawn in one green and
// committed in another, and the preview measured 3.46 against the day ground
// where the committed shape measures 5.56. Fainter AND a different hue, which
// reads as the app changing its mind rather than as a fault.
//
// The sentinel is a colour no skin contains, for the same reason as the roof:
// asserting against #3f8f7a would pass with the literal still in place.
const SENTINEL_SHAPE = '#0088ff';

suite('drawShape2D', 'the preview is the committed colour at a lower alpha, not a second green', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI }, { preview: true },
    shapeEnv({ shapeColor: SENTINEL_SHAPE }));
  const strokes = sets(ctx, 'strokeStyle').map(String);
  const fills = sets(ctx, 'fillStyle').map(String);
  // #0088ff is rgb(0,136,255).
  expect('the preview stroke is the skin colour at 0.72',
    strokes.includes('rgba(0,136,255,0.72)'), true);
  expect('the preview wash is the same colour at 0.06',
    fills.includes('rgba(0,136,255,0.06)'), true);
  expect('and no second green survives',
    [...strokes, ...fills].some(v => v.includes('63,143,122')), false);
});

suite('drawShape2D', 'and a committed shape uses the same colour at full strength', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI }, {}, shapeEnv({ shapeColor: SENTINEL_SHAPE }));
  expect('stroked in the skin colour itself',
    sets(ctx, 'strokeStyle').includes(SENTINEL_SHAPE), true);
  expect('washed in it at 0.09',
    sets(ctx, 'fillStyle').map(String).includes('rgba(0,136,255,0.09)'), true);
});

suite('drawShape2D', 'a shape of one point is not a shape', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: [{ x: 0, z: 0 }] }, {}, shapeEnv());
  expect('nothing is painted', ctx.tape.length, 0);
});

suite('drawShape2D', 'two points stroke an open line, with no fill', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI.slice(0, 2) }, {}, shapeEnv());
  expect('it strokes', count(ctx, 'stroke'), 1);
  expect('it does not close', count(ctx, 'closePath'), 0);
  expect('it does not fill a body', count(ctx, 'fill'), 0);
});

suite('drawShape2D', 'three points close and fill', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI }, {}, shapeEnv());
  expect('it closes', count(ctx, 'closePath'), 1);
  expect('it fills', count(ctx, 'fill'), 1);
  expect('and wears the page colour', sets(ctx, 'strokeStyle').includes('#3f8f7a'), true);
});

suite('drawShape2D', 'a preview wears its own colour and grows no handles', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI }, { preview: true }, shapeEnv());
  expect('no vertex handles', count(ctx, 'fillRect'), 0);
  expect('not the committed colour', sets(ctx, 'strokeStyle').includes('#3f8f7a'), false);
});

suite('drawShape2D', 'a committed shape grows one handle per vertex', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI }, {}, shapeEnv());
  expect('three handles', count(ctx, 'fillRect'), 3);
});

suite('drawShape2D', 'printing drops the handles but keeps the shape', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI }, {}, shapeEnv({ isPrinting: true }));
  expect('no handles', count(ctx, 'fillRect'), 0);
  expect('the shape is still stroked', count(ctx, 'stroke'), 1);
});

suite('drawShape2D', 'a flooring area labels itself with finish and measured area', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI, flooring: { type: 'oak' } }, {}, shapeEnv());
  expect('one label', count(ctx, 'fillText'), 1);
  expect('reading finish then area', calls(ctx, 'fillText')[0][0], 'Oak · 240 sq ft');
});

suite('drawShape2D', 'a preview never labels itself', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI, flooring: { type: 'oak' } }, { preview: true }, shapeEnv());
  expect('no label', count(ctx, 'fillText'), 0);
});

suite('drawDetailTitle2D', 'a library detail\'s title, in paper inches', R => {
  const ctx = recordingCtx();
  const box = R.drawDetailTitle2D(ctx, { x: 0, right: 500, bottom: 100, inchPx: 100, ink: '#112233',
    number: 3, sheet: 7, name: 'EAVE', card: { kind: 'typ' }, scaleText: 'SCALE: X' });
  expect('inked in the ink given', sets(ctx, 'strokeStyle').includes('#112233'), true);
  expect('a TYP. detail is named as typed, no (TYP.) added', calls(ctx, 'fillText').some(c => c[0] === 'EAVE'), true);
  expect('the box starts at the frame and ends at its right', [box.x0, box.x1].join(), '0,500');
  expect('the bubble\'s left edge is on the frame\'s left side', calls(ctx, 'arc').map(c => c[0] - c[2]).join(), '0');
  expect('a bubble 0.48" across, 0.12" under the frame', [box.y0, box.y1].map(Math.round).join(), '112,160');
});

// ── THE SHAPE'S HATCH AND LINETYPE (jb, 6 Nov) ──
//
// toS here is 1 px per ft, so TRI is a 10 px triangle: too small for a
// brick course to land in and plenty for a 6 px dot screen. The finish
// modules are not loaded into this window on purpose -- a page without
// them (the Real Estate plan) must draw the wash and throw nothing.
suite('shapeHatches', 'the five fills jb named, the dot screen, and the eight finishes that mark the sheet', R => {
  const H = R.shapeHatches();
  const ids = H.map(h => h.id);
  expect('black, grey, light grey, white, transparent, dots lead the list',
    ids.slice(0, 6).join(','), 'black,grey,lightgrey,white,transparent,dots');
  expect('then the eight exterior finishes, stucco left out because it draws nothing',
    ids.slice(6, 14).join(','), 'siding_h,siding_v_bb,shake,ledgestone,ashlar,roundstone,fieldstone,brick');
  expect('then CONC and GRASS, scattered marks (jb, 20 Dec 2026)',
    ids.slice(14, 16).join(','), 'conc,grass');
  expect('then DIAGONAL lines (jb, 27 Dec 2026)', ids.slice(16, 17).join(','), 'diagonal');
  expect('then STEEL, the siding and roofing seams (jb, 2 Jan 2027)', ids.slice(17).join(','), 'steel_v');
  expect('BLACK is black ink, not a skin role', H[0].fill, '#000000');
  expect('WHITE is opaque paper', H.find(h => h.id === 'white').fill, '#ffffff');
  expect('TRANSPARENT fills nothing', H.find(h => h.id === 'transparent').fill, null);
  expect('every row has a chip label', H.every(h => typeof h.label === 'string' && h.label), true);
});

suite('shapeHatchOf', 'names a hatch or nothing', R => {
  expect('a known id', R.shapeHatchOf('dots').dots, true);
  expect('a finish id carries its finish', R.shapeHatchOf('brick').finish, 'brick');
  expect('an unknown id is nothing, not a default', R.shapeHatchOf('earth'), null);
  expect('absent is nothing', R.shapeHatchOf(undefined), null);
  expect('CONC is scattered', R.shapeHatchOf('conc').scatter, 'conc');
  expect('GRASS is scattered', R.shapeHatchOf('grass').scatter, 'grass');
});

suite('shapeHatchFill2D', 'a SHAPE hatch in any painter\'s ring (the deck stair pad), marks in the ink given', R => {
  const pts = TRI.map(toS);
  let ctx = recordingCtx();
  expect('an unknown hatch draws nothing and says so', R.shapeHatchFill2D(ctx, toS, pts, 'earth', '#ff0000'), false);
  expect('and paints nothing', ctx.tape.length, 0);
  ctx = recordingCtx();
  expect('BLACK fills', R.shapeHatchFill2D(ctx, toS, pts, 'black', '#ff0000'), true);
  expect('in its own black, not the ink', sets(ctx, 'fillStyle').includes('#000000'), true);
  ctx = recordingCtx();
  R.shapeHatchFill2D(ctx, toS, pts, 'dots', '#FF0000');
  expect('DOTS are inked in the colour given', sets(ctx, 'fillStyle').includes('#ff0000'), true);
  expect('and clipped to the ring', count(ctx, 'clip') >= 1, true);
});

suite('shapeHatchScaleOf', 'a HATCH SCALE as typed, held to 0.1 - 20, or 1', R => {
  expect('a typed scale is kept', R.shapeHatchScaleOf(2.5), 2.5);
  expect('absent is 1', R.shapeHatchScaleOf(undefined), 1);
  expect('nothing or less is 1', R.shapeHatchScaleOf(0), 1);
  expect('too big is held to 20', R.shapeHatchScaleOf(99), 20);
  expect('too small is held to 0.1', R.shapeHatchScaleOf(0.01), 0.1);
});

suite('hatchSpacingIn', 'DIAGONAL\'s spacing in inches, off the hatch\'s scale', R => {
  expect('6" when none is typed', R.hatchSpacingIn(undefined), 6);
  expect('twice the scale, twice the gap', R.hatchSpacingIn(2), 12);
});

suite('shapeHatchInk', 'a shape\'s HATCH COLOUR, or black', R => {
  expect('a #rrggbb is kept, lower case', R.shapeHatchInk('#2E8B57'), '#2e8b57');
  expect('absent is black', R.shapeHatchInk(undefined), '#000000');
  expect('anything else is black', R.shapeHatchInk('green'), '#000000');
});

suite('shapeDashOf', 'absent and DASHED are the 7,4 the shape has always worn', R => {
  expect('absent', R.shapeDashOf(undefined).join(','), '7,4');
  expect('dashed', R.shapeDashOf('dashed').join(','), '7,4');
  expect('a style this window cannot name falls back to the same dash, not to solid',
    R.shapeDashOf('wavy').join(','), '7,4');
});

suite('drawShape2D', 'BLACK fills the box in black and skips the wash', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI, hatch: 'black' }, {}, shapeEnv({ shapeColor: SENTINEL_SHAPE }));
  const fills = sets(ctx, 'fillStyle').map(String);
  expect('filled once', count(ctx, 'fill'), 1);
  expect('in black', fills.includes('#000000'), true);
  expect('and not washed', fills.includes('rgba(0,136,255,0.09)'), false);
  expect('the outline still strokes in the skin colour', sets(ctx, 'strokeStyle').includes(SENTINEL_SHAPE), true);
});

suite('drawShape2D', 'TRANSPARENT fills nothing at all', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI, hatch: 'transparent' }, {}, shapeEnv());
  expect('no fill', count(ctx, 'fill'), 0);
  expect('but the outline', count(ctx, 'stroke'), 1);
});

suite('drawShape2D', 'DOTS clip a screen of black circles to the shape and stroke the SHAPE, not the dots', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI, hatch: 'dots' }, {}, shapeEnv({ shapeColor: SENTINEL_SHAPE }));
  expect('clipped to the shape', count(ctx, 'clip'), 1);
  expect('dots were drawn', count(ctx, 'arc') > 0, true);
  expect('in black', sets(ctx, 'fillStyle').map(String).includes('#000000'), true);
  // The dot pass begins its own path; the stroke after it must stroke a
  // path traced AFTER the last arc, or every dot wears a green ring.
  const tape = ctx.tape;
  const lastArc = tape.map(e => e.op).lastIndexOf('arc');
  const strokeAt = tape.map(e => e.op).lastIndexOf('stroke');
  const retraced = tape.slice(lastArc, strokeAt).some(e => e.op === 'closePath');
  expect('the shape is traced again before the outline is stroked', retraced, true);
});

suite('drawShape2D', 'a finish hatch with no finish module draws the shape and throws nothing', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI, hatch: 'brick' }, {}, shapeEnv());
  expect('no wash either -- brick is not a tint', count(ctx, 'fill'), 0);
  expect('the outline', count(ctx, 'stroke'), 1);
});

suite('drawShape2D', 'a preview ignores the hatch', R => {
  const ctx = recordingCtx();
  R.drawShape2D(ctx, toS, { points: TRI, hatch: 'black' }, { preview: true }, shapeEnv({ shapeColor: SENTINEL_SHAPE }));
  expect('washed, not blacked', sets(ctx, 'fillStyle').map(String).includes('rgba(0,136,255,0.06)'), true);
});

suite('drawShape2D', 'the label and the area: SHOW AREA, and a flooring area that was never told otherwise', R => {
  const say = shape => {
    const ctx = recordingCtx();
    R.drawShape2D(ctx, toS, shape, {}, shapeEnv());
    return calls(ctx, 'fillText').map(a => a[0]);
  };
  expect('a bare shape says nothing', say({ points: TRI }).join('|'), '');
  expect('SHOW AREA on writes the area', say({ points: TRI, showArea: true }).join('|'), '240 sq ft');
  expect('a label writes above the area', say({ points: TRI, label: 'LOT 12', showArea: true }).join('|'), 'LOT 12|240 sq ft');
  expect('a flooring area still says finish and area', say({ points: TRI, flooring: { type: 'oak' } }).join('|'), 'Oak · 240 sq ft');
  expect('SHOW AREA off silences the figure, the finish stays', say({ points: TRI, flooring: { type: 'oak' }, showArea: false }).join('|'), 'Oak');
});

// ── drawBoneyardMark2D ──
const markEnv = () => ({
  geometryFor: () => ({ center: { x: 10, z: 0 }, ux: 1, uz: 0 }),
  label: () => '',
});

suite('drawBoneyardMark2D', 'a mark with no geometry paints nothing', R => {
  const ctx = recordingCtx();
  R.drawBoneyardMark2D(ctx, toS, {}, { widthFt: 3, type: 'window' }, '#c33', { geometryFor: () => null });
  expect('nothing is painted', ctx.tape.length, 0);
});

suite('drawBoneyardMark2D', 'the three kinds carry three different letters', R => {
  const letterFor = type => {
    const ctx = recordingCtx();
    R.drawBoneyardMark2D(ctx, toS, {}, { widthFt: 3, type }, '#c33', markEnv());
    return calls(ctx, 'fillText')[0][0];
  };
  expect('a door reads D', letterFor('door'), 'D');
  expect('a gable bump reads G', letterFor('gable-bump'), 'G');
  expect('a window reads W', letterFor('window'), 'W');
});

suite('drawBoneyardMark2D', 'the mark wears the colour it was handed', R => {
  const ctx = recordingCtx();
  R.drawBoneyardMark2D(ctx, toS, {}, { widthFt: 3, type: 'window' }, '#abcdef', markEnv());
  expect('stroke', sets(ctx, 'strokeStyle').includes('#abcdef'), true);
  expect('and fill', sets(ctx, 'fillStyle').includes('#abcdef'), true);
});

suite('drawBoneyardMark2D', 'a mark is a bar with a tick at each end', R => {
  const ctx = recordingCtx();
  R.drawBoneyardMark2D(ctx, toS, {}, { widthFt: 4, type: 'window' }, '#c33', markEnv());
  expect('the bar plus two ticks', count(ctx, 'stroke'), 3);
  const bar = calls(ctx, 'lineTo')[0];
  expect('the bar spans the mark width in screen units', bar[0] - calls(ctx, 'moveTo')[0][0], 40);
});

// ── drawNoteScreen2D: the leader, the box, and which way the block grows ──
const noteEnv = { color: '#c33', fillColor: '#ffe' };
const NOTE = { body: 'NOSING 1 IN', end: 'line', fill: false, outline: false };

// noteBoxScreen2D is the box a page hit-tests a note by (MODEL.html noteAt),
// so it must be the box the painter draws: same left edge, same height.
suite('noteBoxScreen2D', 'the box grows away from the anchor and fits every line', R => {
  const right = R.noteBoxScreen2D(recordingCtx(), { x: 100, y: 100 }, { x: 200, y: 60 }, { ...NOTE, body: 'TWO\nLINES' });
  expect('placed right of the anchor it starts at the text point', right.left, 200);
  expect('two lines high plus the padding', right.height, 2 * 14 + 8);
  expect('centred on the text point', right.top + right.height / 2, 60);
  expect('right is left plus width', right.right - right.left, right.width);
  const left = R.noteBoxScreen2D(recordingCtx(), { x: 100, y: 100 }, { x: 20, y: 60 }, NOTE);
  expect('placed left of it, the box ends at the text point', left.right, 20);
  const drawn = recordingCtx();
  R.drawNoteScreen2D(drawn, { x: 100, y: 100 }, { x: 200, y: 60 }, { ...NOTE, outline: true }, {}, noteEnv);
  const [x, y, w, h] = calls(drawn, 'roundRect')[0];
  const box = R.noteBoxScreen2D(recordingCtx(), { x: 100, y: 100 }, { x: 200, y: 60 }, NOTE);
  expect('the painter draws exactly that box', JSON.stringify([x, y, w, h]),
    JSON.stringify([box.left, box.top, box.width, box.height]));
});

// A NOTE BOX SIZED BY HAND (jb, 21 Dec 2026): the words wrap at the spaces
// to the width, ENTER still breaks, a word longer than the box breaks where
// it must, and the box is as wide as set and as tall as asked.
suite('noteWrapRanges', 'words wrap at spaces to the width; ENTER and long words break', R => {
  const shown = 'AB CD EF\nGHIJKLMN';
  const measure = (a, b) => (b - a) * 10;
  const lines = R.noteWrapRanges(shown, 55, measure).map(([a, b]) => shown.slice(a, b));
  expect('wrapped at the spaces, ENTER kept, the long word cut to fit',
    JSON.stringify(lines), JSON.stringify(['AB CD', 'EF', 'GHIJK', 'LMN']));
  const wide = R.noteWrapRanges(shown, 1000, measure).map(([a, b]) => shown.slice(a, b));
  expect('wide enough, only ENTER breaks', JSON.stringify(wide), JSON.stringify(['AB CD EF', 'GHIJKLMN']));
  const blank = R.noteWrapRanges('A\n\nB', 100, measure).map(([a, b]) => shown.slice(a, b).length);
  expect('an empty line stays a line', blank.length, 3);
  const at = { x: 100, y: 100 };
  const sized = R.noteBoxScreen2D(recordingCtx(), at, at, { ...NOTE, body: 'ONE TWO THREE FOUR', node: 'tl', wrapEm: 3, boxHEm: 10 });
  expect('the box is the width it was set to', sized.boxW, 3 * 12 + 12);
  expect('the words take more than one line', sized.lines.length > 1, true);
  expect('the box is as tall as asked', sized.boxH, 10 * 12 + 8);
  const fits = R.noteBoxScreen2D(recordingCtx(), at, at, { ...NOTE, body: 'ONE TWO THREE FOUR', node: 'tl', wrapEm: 3, boxHEm: 0.1 });
  expect('never shorter than the words', fits.boxH, fits.lines.length * 14 + 8);
});

// A NOTE AT ITS REAL SIZE (DXF text): lettered heightFt tall at the plan's
// scale, so it doubles when the plan zooms in twice as far, and turned.
suite('noteBoxScreen2D', 'a note with heightFt is sized by the plan, not the screen', R => {
  const WORLD = { body: 'KITCHEN', end: 'none', heightFt: 0.5, rot: 0, align: 'left', baseline: 'top' };
  const at = { x: 100, y: 100 };
  const near = R.noteBoxScreen2D(recordingCtx(), at, at, WORLD, 20);
  const far = R.noteBoxScreen2D(recordingCtx(), at, at, WORLD, 40);
  expect('it is lettered at the plan\'s scale', far.height, near.height * 2);
  expect('hung from its point when set top-left', JSON.stringify([near.left, near.top]), '[100,100]');
  const turned = R.noteBoxScreen2D(recordingCtx(), at, at, { ...WORLD, rot: Math.PI / 2 }, 20);
  expect('a quarter turn stands it up: the box is as tall as it was wide',
    Math.round(turned.height), Math.round(near.width));
  const flat = R.noteBoxScreen2D(recordingCtx(), at, at, WORLD);
  expect('without a scale it is the fixed screen note', flat.world, undefined);
  const ctx = recordingCtx();
  R.drawNoteScreen2D(ctx, at, at, WORLD, { pxPerFt: 20 }, noteEnv);
  expect('painted once, its words', calls(ctx, 'fillText')[0][0], 'KITCHEN');
  expect('no box round DXF text', count(ctx, 'roundRect'), 0);
});

suite('drawNoteScreen2D', 'the body is painted, one fillText per line', R => {
  const ctx = recordingCtx();
  R.drawNoteScreen2D(ctx, { x: 100, y: 100 }, { x: 200, y: 60 }, { ...NOTE, body: 'TWO\nLINES' }, {}, noteEnv);
  expect('two rows', count(ctx, 'fillText'), 2);
  expect('first row', calls(ctx, 'fillText')[0][0], 'TWO');
  expect('second row', calls(ctx, 'fillText')[1][0], 'LINES');
  const firstY = calls(ctx, 'fillText')[0][2], secondY = calls(ctx, 'fillText')[1][2];
  expect('the second row sits one line lower', secondY - firstY, 14);
});

suite('drawNoteScreen2D', 'the block grows away from the anchor', R => {
  const leftOf = textX => {
    const ctx = recordingCtx();
    R.drawNoteScreen2D(ctx, { x: 100, y: 100 }, { x: textX, y: 100 }, { ...NOTE, outline: true }, {}, noteEnv);
    return calls(ctx, 'roundRect')[0][0];
  };
  const toTheRight = leftOf(200);
  const toTheLeft = leftOf(20);
  expect('placed right of the anchor, the box starts at the text point', toTheRight, 200);
  expect('placed left of it, the box ends there instead', toTheLeft < 20, true);
});

suite('drawNoteScreen2D', 'the leader meets the near edge of the block', R => {
  const ctx = recordingCtx();
  R.drawNoteScreen2D(ctx, { x: 100, y: 100 }, { x: 200, y: 60 }, NOTE, {}, noteEnv);
  expect('one leader', count(ctx, 'lineTo'), 1);
  expect('it ends on the anchor', JSON.stringify(calls(ctx, 'lineTo')[0]), '[100,100]');
  expect('and starts at the near edge, not the far one', calls(ctx, 'moveTo')[0][0], 200);
});

suite('drawNoteScreen2D', 'end "none" draws no leader at all', R => {
  const ctx = recordingCtx();
  R.drawNoteScreen2D(ctx, { x: 100, y: 100 }, { x: 200, y: 60 }, { ...NOTE, end: 'none' }, {}, noteEnv);
  expect('no leader', count(ctx, 'lineTo'), 0);
  expect('but the text is still painted', count(ctx, 'fillText'), 1);
});

suite('drawNoteScreen2D', 'end "arrow" adds a filled head at the anchor', R => {
  const plain = recordingCtx();
  R.drawNoteScreen2D(plain, { x: 100, y: 100 }, { x: 200, y: 60 }, NOTE, {}, noteEnv);
  const arrow = recordingCtx();
  R.drawNoteScreen2D(arrow, { x: 100, y: 100 }, { x: 200, y: 60 }, { ...NOTE, end: 'arrow' }, {}, noteEnv);
  expect('a plain leader fills nothing', count(plain, 'fill'), 0);
  expect('an arrow head is filled', count(arrow, 'fill'), 1);
  expect('and is built at the anchor', JSON.stringify(calls(arrow, 'moveTo').pop()), '[100,100]');
});

// OPAQUE WHITE (jb, 14 Dec 2026): a filled note is solid paper, whatever
// the old MASK's fillOpacity says, so it covers the lines behind it.
suite('drawNoteScreen2D', 'a filled note is solid in the fill colour (OPAQUE WHITE)', R => {
  const ctx = recordingCtx();
  R.drawNoteScreen2D(ctx, { x: 100, y: 100 }, { x: 200, y: 60 },
    { ...NOTE, fill: true, fillOpacity: 0.25 }, {}, noteEnv);
  expect('the box is filled', count(ctx, 'fill'), 1);
  expect('in the fill colour', sets(ctx, 'fillStyle').includes('#ffe'), true);
  expect('solid, not the old opacity', sets(ctx, 'globalAlpha').includes(0.25), false);
});

suite('drawNoteScreen2D', 'a preview is drawn faint and dashed', R => {
  const ctx = recordingCtx();
  R.drawNoteScreen2D(ctx, { x: 100, y: 100 }, { x: 200, y: 60 }, NOTE, { preview: true }, noteEnv);
  expect('faint', sets(ctx, 'globalAlpha')[0], 0.6);
  expect('and the leader is dashed', JSON.stringify(calls(ctx, 'setLineDash')[0][0]), '[5,4]');
});

// THE NOTE'S LOOK (jb, 10 Nov, the NOTE properties panel): the tables the
// panel reads, and what each field does to the box and the paint.
suite('noteFonts', 'five faces, HAND first, each with a family and a weight', R => {
  expect('five', R.noteFonts().length, 5);
  expect('HAND is the first and the fallback', R.noteFonts()[0].id, 'hand');
  expect('every face has a family', R.noteFonts().every(f => typeof f.family === 'string' && f.family.length > 0), true);
  expect('and a weight', R.noteFonts().every(f => Number.isFinite(f.weight)), true);
  expect('the ids the format keeps', R.noteFonts().map(f => f.id).join(','), 'hand,dims,plain,serif,mono');
  const dims = R.archicadDim2D();
  expect('DIMS is the dimensions own weight', R.noteFontOf('dims').weight, dims.weight);
  expect('and family', R.noteFontOf('dims').family.split(',')[0], dims.font.split(',')[0]);
});
suite('noteRuns', 'a note\'s lines as runs of bold / italic / underline (jb, 14 Dec 2026, Ctrl+B / I / U)', R => {
  const runs = R.noteRuns({ body: 'AB\nCD', fmt: [[1, 4, 'bu']] });
  const shape = lines => lines.map(l => l.map(r => `${r.text}:${r.flags}`).join('|')).join('/');
  expect('a mark splits a line into runs and stops at the newline', shape(runs), 'A:|B:bu/C:bu|D:');
  expect('flags read as booleans', runs[0][1].b && runs[0][1].u && !runs[0][1].i, true);
  expect('no marks: one plain run a line', shape(R.noteRuns({ body: 'X\nY' })), 'X:/Y:');
  expect('CAPS letters the runs', shape(R.noteRuns({ body: 'ab', caps: true, fmt: [[0, 1, 'i']] })), 'A:i|B:');
  expect('overlapping marks add up', shape(R.noteRuns({ body: 'abc', fmt: [[0, 2, 'b'], [1, 3, 'u']] })), 'a:b|b:bu|c:u');
  expect('a mark past the end is cut to the words', shape(R.noteRuns({ body: 'ab', fmt: [[1, 99, 'i']] })), 'a:|b:i');
});
suite('noteFontOf', 'a known id finds its face; an unknown one is HAND', R => {
  expect('mono', R.noteFontOf('mono').id, 'mono');
  expect('unknown falls back to HAND', R.noteFontOf('comic').id, 'hand');
  expect('and so does none', R.noteFontOf(undefined).id, 'hand');
  const ctx = recordingCtx();
  R.drawNoteScreen2D(ctx, { x: 100, y: 100 }, { x: 200, y: 60 }, { ...NOTE, font: 'mono' }, {}, noteEnv);
  expect('the painter letters in that face', sets(ctx, 'font').some(f => /Courier/.test(f)), true);
});
suite('noteNodes', 'AUTO and the nine points of the block', R => {
  expect('ten', R.noteNodes().length, 10);
  expect('AUTO first', R.noteNodes()[0], 'auto');
  expect('the nine', R.noteNodes().slice(1).join(','), 'tl,t,tr,l,c,r,bl,b,br');
  const at = { x: 0, y: 0 }, t = { x: 100, y: 100 };
  const box = node => R.noteBoxScreen2D(recordingCtx(), at, t, { ...NOTE, node });
  expect('TOP LEFT hangs the block from the text point', JSON.stringify([box('tl').left, box('tl').top]), '[100,100]');
  expect('CENTER puts the point in the middle', JSON.stringify([box('c').left + box('c').width / 2, box('c').top + box('c').height / 2]), '[100,100]');
  expect('BOTTOM RIGHT ends the block at the point', JSON.stringify([box('br').right, box('br').bottom]), '[100,100]');
  expect('TOP centres it above', JSON.stringify([box('t').left + box('t').width / 2, box('t').top]), '[100,100]');
  expect('an unknown node is AUTO: the near side', box('sideways').left, 100);
  const drawn = recordingCtx();
  R.drawNoteScreen2D(drawn, at, t, { ...NOTE, node: 'br', outline: true }, {}, noteEnv);
  const [x, y, w, h] = calls(drawn, 'roundRect')[0];
  expect('the painter draws the box where the node put it', JSON.stringify([x + w, y + h]), '[100,100]');
});
suite('noteEnds', 'arrow, line, dot, none -- and each paints as named', R => {
  expect('four', R.noteEnds().join(','), 'arrow,line,dot,none');
  const paint = end => {
    const ctx = recordingCtx();
    R.drawNoteScreen2D(ctx, { x: 100, y: 100 }, { x: 200, y: 60 }, { ...NOTE, end }, {}, noteEnv);
    return ctx;
  };
  expect('DOT is a filled circle on the anchor', count(paint('dot'), 'arc'), 1);
  expect('and no arrowhead', count(paint('dot'), 'closePath'), 0);
  expect('ARROW is a head and no circle', count(paint('arrow'), 'arc'), 0);
  expect('STRAIGHT is the line alone', count(paint('line'), 'arc') + count(paint('line'), 'closePath'), 0);
});
suite('noteBoxScreen2D', 'JUSTIFY, CAPS, ROTATE and a sized block with padding', R => {
  const at = { x: 0, y: 0 }, t = { x: 100, y: 100 };
  const ctx = recordingCtx();
  R.drawNoteScreen2D(ctx, at, t, { ...NOTE, body: 'a\nbb', align: 'center', caps: true, node: 'tl' }, {}, noteEnv);
  expect('CAPS letters the words in capitals', calls(ctx, 'fillText').map(c => c[0]).join('|'), 'A|BB');
  const box = R.noteBoxScreen2D(recordingCtx(), at, t, { ...NOTE, body: 'a\nbb', node: 'tl' });
  expect('centred lines land on the block-s middle', calls(ctx, 'fillText')[0][1], 100 + box.width / 2);
  const right = recordingCtx();
  R.drawNoteScreen2D(right, at, t, { ...NOTE, body: 'a', align: 'right', node: 'tl' }, {}, noteEnv);
  expect('right-set lines end at the padding', calls(right, 'fillText')[0][1], 100 + box.width - 6);
  const plain = recordingCtx();
  R.drawNoteScreen2D(plain, at, t, { ...NOTE, body: 'a' }, {}, noteEnv);
  expect('without the switch the words are as stored', calls(plain, 'fillText')[0][0], 'a');
  const turned = R.noteBoxScreen2D(recordingCtx(), at, t, { ...NOTE, body: 'WIDE WORDS', node: 'tl', rot: Math.PI / 2 });
  const flat = R.noteBoxScreen2D(recordingCtx(), at, t, { ...NOTE, body: 'WIDE WORDS', node: 'tl' });
  expect('a quarter turn stands the block up', Math.round(turned.height), Math.round(flat.width));
  expect('above the point', Math.round(turned.bottom), 100);
  const drawnTurned = recordingCtx();
  R.drawNoteScreen2D(drawnTurned, at, t, { ...NOTE, node: 'tl', rot: Math.PI / 2 }, {}, noteEnv);
  expect('a turned block is painted through a rotate', count(drawnTurned, 'rotate'), 1);
  expect('an unturned one is not', count(plain, 'rotate'), 0);
  const sized = R.noteBoxScreen2D(recordingCtx(), at, t, { ...NOTE, body: 'A', node: 'tl', heightFt: 1 }, 10);
  expect('a sized note is padded round its letters', sized.height > 10 * 1.4 * 1.2, true);
  const dxf = R.noteBoxScreen2D(recordingCtx(), at, t, { ...NOTE, body: 'A', heightFt: 1, baseline: 'top' }, 10);
  expect('a DXF note keeps its bare block', Math.round(dxf.height * 100) / 100, Math.round(10 * 1.4 * 1.2 * 100) / 100);
  const inked = recordingCtx();
  R.drawNoteScreen2D(inked, { x: 100, y: 100 }, { x: 200, y: 60 }, { ...NOTE, weight: 5, style: 'dashed' }, {}, noteEnv);
  expect('a leader with a weight strokes at it', sets(inked, 'lineWidth')[0] > 1, true);
  expect('and a style dashes it', calls(inked, 'setLineDash')[0][0].length > 0, true);
});

suite('drawNoteScreen2D', 'the bullnose cannot exceed half the box', R => {
  const ctx = recordingCtx();
  R.drawNoteScreen2D(ctx, { x: 100, y: 100 }, { x: 200, y: 60 },
    { ...NOTE, outline: true, bullnose: 9999 }, {}, noteEnv);
  const [, , boxW, boxH, radius] = calls(ctx, 'roundRect')[0];
  expect('clamped to half the shorter side', radius, Math.min(boxH / 2, boxW / 2));
});

// ── drawStairNotes2D: the pane filter, and that a note reaches the painter ──
const stairFrame = over => ({
  stair: { levelId: 'L1' },
  rects: { section: { x: 0, y: 0, w: 400, h: 300 }, plan: { x: 400, y: 0, w: 400, h: 300 } },
  paneScreen: (pane, pt) => ({ x: pt.x + (pane === 'plan' ? 400 : 0), y: pt.y }),
  paneAt: () => 'section',
  ...over,
});
const stairEnv = over => ({
  notes: [], anchor: null, hover: null, pending: null, noteEditor: false, noteDraft: '',
  noteColor: '#c33', noteFillColor: '#ffe',
  previewStyle: body => ({ body, end: 'arrow', fill: false, outline: false }),
  ...over,
});
const COMMITTED = {
  view: 'stair', levelId: 'L1', pane: 'section',
  anchor: { x: 10, y: 10 }, text: { x: 120, y: 40 }, body: 'NOSING 1 IN', end: 'line',
};

suite('drawStairNotes2D', 'a committed note paints its own body', R => {
  const ctx = recordingCtx();
  R.drawStairNotes2D(ctx, stairFrame(), stairEnv({ notes: [COMMITTED] }));
  expect('the text reaches the canvas', calls(ctx, 'fillText').map(a => a[0]).join('|'), 'NOSING 1 IN');
});

suite('drawStairNotes2D', 'a committed note is placed at its pane-projected points', R => {
  const ctx = recordingCtx();
  R.drawStairNotes2D(ctx, stairFrame(), stairEnv({ notes: [COMMITTED] }));
  expect('the leader ends on the projected anchor', JSON.stringify(calls(ctx, 'lineTo')[0]), '[10,10]');
});

suite('drawStairNotes2D', 'a plan-pane note is projected into the plan pane', R => {
  const ctx = recordingCtx();
  R.drawStairNotes2D(ctx, stairFrame(), stairEnv({ notes: [{ ...COMMITTED, pane: 'plan' }] }));
  expect('the anchor carries the plan pane offset', JSON.stringify(calls(ctx, 'lineTo')[0]), '[410,10]');
});

suite('drawStairNotes2D', 'notes belonging elsewhere are left alone', R => {
  const paintedFor = note => {
    const ctx = recordingCtx();
    R.drawStairNotes2D(ctx, stairFrame(), stairEnv({ notes: [note] }));
    return painted(ctx);
  };
  expect('another level', paintedFor({ ...COMMITTED, levelId: 'L2' }), false);
  expect('another view', paintedFor({ ...COMMITTED, view: 'plan' }), false);
  expect('but this one is painted', paintedFor(COMMITTED), true);
});

suite('drawStairNotes2D', 'a note on a pane this frame does not have is skipped', R => {
  const ctx = recordingCtx();
  R.drawStairNotes2D(ctx, stairFrame({ rects: { plan: { x: 0, y: 0 } } }),
    stairEnv({ notes: [COMMITTED] }));
  expect('nothing painted', painted(ctx), false);
});

suite('drawStairNotes2D', 'an anchor being placed with no hover is a bare ring', R => {
  const ctx = recordingCtx();
  R.drawStairNotes2D(ctx, stairFrame(),
    stairEnv({ anchor: { view: 'stair', pane: 'section', pt: { x: 30, y: 40 } } }));
  expect('a ring', count(ctx, 'arc'), 1);
  expect('at the anchor', JSON.stringify(calls(ctx, 'arc')[0].slice(0, 2)), '[30,40]');
  expect('and no note block', count(ctx, 'fillText'), 0);
});

suite('drawStairNotes2D', 'once the cursor moves off the anchor, a preview follows it', R => {
  const ctx = recordingCtx();
  R.drawStairNotes2D(ctx, stairFrame(), stairEnv({
    anchor: { view: 'stair', pane: 'section', pt: { x: 30, y: 40 } },
    hover: { x: 150, y: 90 },
  }));
  expect('no bare ring now', count(ctx, 'arc'), 0);
  expect('a preview block instead', count(ctx, 'fillText'), 1);
  expect('drawn faint, which only arrives as an option', sets(ctx, 'globalAlpha')[0], 0.6);
});

suite('drawStairNotes2D', 'the note being typed is painted only while the editor is open', R => {
  const pending = { view: 'stair', pane: 'section', anchor: { x: 10, y: 10 }, text: { x: 120, y: 40 } };
  const shut = recordingCtx();
  R.drawStairNotes2D(shut, stairFrame(), stairEnv({ pending, noteEditor: false, noteDraft: 'RISER' }));
  expect('editor shut, nothing painted', painted(shut), false);
  const open = recordingCtx();
  R.drawStairNotes2D(open, stairFrame(), stairEnv({ pending, noteEditor: true, noteDraft: 'RISER' }));
  expect('editor open, the draft is painted', calls(open, 'fillText').map(a => a[0]).join('|'), 'RISER');
});

// ── drawDimension2D ──
const dimColors = {
  stroke: '#233', preview: '#39f', selected: '#f60', selectedHalo: '#fd8', labelBack: '#fff',
};
const dimEnv = { colors: dimColors, label: ft => `${ft.toFixed(1)}'` };

suite('drawDimension2D', 'a dimension with no length is not drawn', R => {
  const ctx = recordingCtx();
  R.drawDimension2D(ctx, toS, { start: { x: 5, z: 5 }, end: { x: 5, z: 5 } }, {}, dimEnv);
  expect('nothing painted', ctx.tape.length, 0);
});

suite('drawDimension2D', 'the measurement is the world distance, formatted by the page', R => {
  const ctx = recordingCtx();
  R.drawDimension2D(ctx, toS, { start: { x: 0, z: 0 }, end: { x: 12, z: 5 } }, {}, dimEnv);
  expect('13 feet, through env.label', calls(ctx, 'fillText')[0][0], "13.0'");
});

// ON A SHEET THE LINE IS WHERE IT IS STORED (Movie's roof plan, 11 Oct):
// the screen stands it 19 px off its record, and a sheet's frame -- sized to
// the records -- clipped the outer rows of every stack off the paper.
// DIM STYLE ARCHICAD (jb, 19-20 Dec 2026): slashes for arrowheads, grey
// lines, plain figure above the line, whole feet short.
suite('archicadFigure2D', 'whole feet short, inches and fractions kept', R => {
  expect('13 feet', R.archicadFigure2D('13\'-0"'), '13\'');
  expect('6\'-8"', R.archicadFigure2D('6\'-8"'), '6\'-8"');
  expect('a fraction keeps its zero inches', R.archicadFigure2D('10\'-0 1/4"'), '10\'-0 1/4"');
  expect('words ride along', R.archicadFigure2D('46\'-0" HEEL'), '46\' HEEL');
  expect('metric untouched', R.archicadFigure2D('915'), '915');
});
suite('drawDimTick2D', 'a 45-degree slash through the point, bottom-left to top-right on a level line', R => {
  const ctx = recordingCtx();
  R.drawDimTick2D(ctx, { x: 10, y: 10 }, 0, 4);
  const [from] = calls(ctx, 'moveTo'), [to] = calls(ctx, 'lineTo');
  expect('one stroke', count(ctx, 'stroke'), 1);
  expect('starts low left', from[0] < 10 && from[1] > 10, true);
  expect('ends high right', to[0] > 10 && to[1] < 10, true);
  expect('at 45 degrees', Math.abs(Math.abs(to[0] - from[0]) - Math.abs(to[1] - from[1])) < 1e-9, true);
  const back = recordingCtx();
  R.drawDimTick2D(back, { x: 10, y: 10 }, Math.PI, 4);
  expect('the same slash whichever way the line was drawn',
    JSON.stringify(calls(back, 'lineTo')[0].map(v => +v.toFixed(6))), JSON.stringify(to.map(v => +v.toFixed(6))));
});
suite('archicadDim2D', 'drawDimension2D in ARCHICAD: no arrowheads, ink slashes, grey lines, no plate', R => {
  expect('sizes are numbers', [R.archicadDim2D().lineWidth, R.archicadDim2D().tickWidth, R.archicadDim2D().tickHalf]
    .every(v => typeof v === 'number' && v > 0), true);
  const rough = recordingCtx();
  R.drawDimension2D(rough, toS, { start: { x: 0, z: 0 }, end: { x: 13, z: 0 } }, {}, dimEnv);
  const arch = recordingCtx();
  R.drawDimension2D(arch, toS, { start: { x: 0, z: 0 }, end: { x: 13, z: 0 } }, {},
    { ...dimEnv, colors: { ...dimColors, ink: '#111' }, dimStyle: 'archicad', label: () => '13\'-0"' });
  expect('rough has its two arrowheads', count(rough, 'fill'), 2);
  expect('archicad has none', count(arch, 'fill'), 0);
  expect('in the ink', sets(arch, 'strokeStyle').includes('#111'), true);
  expect('lines grey', sets(arch, 'globalAlpha').includes(R.archicadDim2D().lineAlpha), true);
  expect('slashes heavier than the line', sets(arch, 'lineWidth').includes(R.archicadDim2D().tickWidth), true);
  expect('whole feet short', calls(arch, 'fillText')[0][0], '13\'');
  expect('no plate', count(arch, 'fillRect'), 0);
});

suite('drawDimension2D', 'a sheet draws the line on its record, the screen stands it off', R => {
  const dim = { start: { x: 0, z: 0 }, end: { x: 12, z: 0 } };
  const lineYs = env => {
    const ctx = recordingCtx();
    R.drawDimension2D(ctx, toS, dim, {}, env);
    return calls(ctx, 'lineTo').filter(a => a[0] === 520).map(a => a[1]);
  };
  expect('the screen stands the line 19 px off', lineYs(dimEnv).includes(319), true);
  expect('a sheet puts it on the record', lineYs({ ...dimEnv, atLine: true }).includes(300), true);
  expect('and its ticks reach back toward the building',
    lineYs({ ...dimEnv, atLine: true }).includes(319), false);
});

// ── THE FIGURE THAT WILL NOT FIT ITS OWN RUN ──────────────────────────
//
// Movie, 29 Sep: "the wall thicknesses can be displayed with text side 1/2 of
// the wall to wall normal dimensions (3.5" / 5.5")". A-DIMS-INT strings both
// faces of every wall, so a 5 1/2" figure between two arrowheads is now a
// thing this painter is routinely asked to draw. THE STEP IS THREE QUARTERS,
// NOT HALF, since 12 Oct ("make it about 75% the size of other dims"): half
// read too small on the sheet. These checks pin the rule, not the fraction --
// only TIGHT_8 moved.
//
// WHAT THESE CAN AND CANNOT PROVE. recordingCtx's measureText is a
// proportional stand-in -- `text.length * 6`, and deliberately blind to the
// font -- so these pin WHICH SIDE OF THE RULE a given run falls on, and not
// that an 11px figure is really that many pixels wide. The rule is what the
// painter decides; the true width is the browser's business.
//
// The last font set is the one the label carries: the painter sets the full
// size first to measure with, so a check reading the first would report the
// full size every time and pass against a painter that never halved anything.
// The module arrives as each suite's argument, so it is passed in rather
// than reached for: nothing at file scope here holds it.
const dimFont = (R, dim) => {
  const ctx = recordingCtx();
  R.drawDimension2D(ctx, toS, dim, {}, dimEnv);
  return sets(ctx, 'font').pop();
};
const FULL_11 = "600 11px 'Barlow Condensed', system-ui, sans-serif";
const TIGHT_8 = "600 8px 'Barlow Condensed', system-ui, sans-serif";

suite('drawDimension2D', 'a figure with room keeps its full size', R => {
  expect('12 ft of run is room enough',
    dimFont(R, { start: { x: 0, z: 0 }, end: { x: 12, z: 0 } }), FULL_11);
});

// THE INK IN PAPER UNITS (Movie, 11 Oct: "on the construction plans the
// DIMENSIONS shouldn't change size when i zoom in and out"). A sheet passes
// its zoom over its print zoom; the figure, the stand-off and the plate all
// follow it, and 1 -- print, DXF, Model Space -- is the old drawing exactly.
suite('drawDimension2D', 'a sheet zoomed in draws its dimension ink bigger', R => {
  const dim = { start: { x: 0, z: 0 }, end: { x: 12, z: 0 } };
  const fontAt = env => { const ctx = recordingCtx(); R.drawDimension2D(ctx, toS, dim, {}, env); return sets(ctx, 'font').pop(); };
  expect('no scale is the screen size', fontAt(dimEnv), FULL_11);
  expect('a scale of 1 is the print size, unchanged', fontAt({ ...dimEnv, inkScale: 1 }), FULL_11);
  expect('twice the zoom is twice the figure', fontAt({ ...dimEnv, inkScale: 2 }),
    "600 22px 'Barlow Condensed', system-ui, sans-serif");
  const lineYs = env => { const ctx = recordingCtx(); R.drawDimension2D(ctx, toS, dim, {}, env); return calls(ctx, 'lineTo').filter(a => a[0] === 520).map(a => a[1]); };
  expect('and the stand-off doubles with it', lineYs({ ...dimEnv, inkScale: 2 }).includes(338), true);
  const plate = env => { const ctx = recordingCtx(); R.drawDimension2D(ctx, toS, dim, {}, env); return calls(ctx, 'fillRect').pop()[3]; };
  expect('the label plate grows with its figure', plate({ ...dimEnv, inkScale: 2 }), 30);
});

suite('drawDimension2D', 'a wall-thickness run steps the figure down', R => {
  // 5 1/2 inches -- the 2x6 Movie named, and the run A-DIMS-INT draws between
  // a wall's two faces.
  expect('a 5 1/2 inch run cannot hold an 11px figure',
    dimFont(R, { start: { x: 0, z: 0 }, end: { x: 5.5 / 12, z: 0 } }), TIGHT_8);
  expect('nor can a 3 1/2 inch one',
    dimFont(R, { start: { x: 0, z: 0 }, end: { x: 3.5 / 12, z: 0 } }), TIGHT_8);
});

// BOTH SIDES OF THE LINE. A rule that halved everything, or nothing, passes
// the two suites above; only a cut in the right place passes these.
//
// THE ARITHMETIC, because guessing it is how this check was wrong first
// time. dimEnv.label prints one decimal and a foot mark -- "3.7'" is FOUR
// characters, which the stand-in makes 24px, not the five I assumed. toS is
// 10px to the foot and the two arrowheads take 12, so the cut lands where
// 10 * ft - 12 crosses 24: at 3.6 ft. These straddle it by a tenth.
suite('drawDimension2D', 'the size changes at the width of the figure', R => {
  expect('3.7 ft leaves 25px for a 24px figure, so it stays full',
    dimFont(R, { start: { x: 0, z: 0 }, end: { x: 3.7, z: 0 } }), FULL_11);
  expect('3.5 ft leaves 23px for the same figure, so it steps down',
    dimFont(R, { start: { x: 0, z: 0 }, end: { x: 3.5, z: 0 } }), TIGHT_8);
});

// ── AND IT STEPS OUTBOARD ───────────────────────────────────────────────────
//
// Movie, 13 Oct, marking in red where he wanted them: "for the 'smaller'
// sized dimensions INT WALL, roof overhang etc. can you position the text
// over/under the line (put it FURTHER from the house - on the side AWAY from
// the house".
//
// WHICH SIDE IS THE POINT, not merely that it moved. The painter has no idea
// where the house is -- but it already knows which way it stood the line off
// from what it measures, and outboard is further the same way. So these read
// the figure against the RECORD (z = 0, screen y 300) and against the line.
// The sheet case is here because it is the one where the two swap roles: the
// line is ON the record and the ticks reach back toward the building, so a
// push that merely copied the screen's arithmetic would land the figure
// inside the house.
//
// labelAlongLine2D translates to the midpoint of the line it is handed, so
// the translate is where the figure went.
const dimLabelAt = (R, dim, env = dimEnv) => {
  const ctx = recordingCtx();
  R.drawDimension2D(ctx, toS, dim, {}, env);
  return calls(ctx, 'translate').pop();
};
suite('drawDimension2D', 'a stepped-down figure sits off the line, away from what it measures', R => {
  // 3.5 ft: too tight for the full figure, room for the stepped-down one.
  const TIGHT = { start: { x: 0, z: 0 }, end: { x: 3.5, z: 0 } };
  const ROOMY = { start: { x: 0, z: 0 }, end: { x: 12, z: 0 } };
  expect('a full-size figure is still on its line', dimLabelAt(R, ROOMY)[1], 319);
  expect('the stepped-down one is off it', dimLabelAt(R, TIGHT)[1], 329);
  expect('on the far side of the line from what it measures',
    dimLabelAt(R, TIGHT)[1] > 319, true);
  expect('and still centred on its run', dimLabelAt(R, TIGHT)[0], 417.5);

  const sheet = { ...dimEnv, atLine: true };
  expect('a sheet puts the full-size figure on the record',
    dimLabelAt(R, ROOMY, sheet)[1], 300);
  expect('and steps the tight one off it, away from the ticks',
    dimLabelAt(R, TIGHT, sheet)[1], 310);

  // IN PAPER UNITS like the rest of this painter's ink, so a zoomed sheet
  // holds the gap instead of closing it.
  // (4.2 ft, since the arrowheads double too and this ctx's figure does not.)
  expect('twice the zoom is twice the step',
    dimLabelAt(R, { start: { x: 0, z: 0 }, end: { x: 4.2, z: 0 } }, { ...dimEnv, atLine: true, inkScale: 2 })[1], 320);
});

// AND ONE THAT STILL OVERFLOWS STEPS OUT A SECOND ROW (jb, 25 Nov 2026, the
// ROOF plan zoomed right in: a 15/16" piece's figure lay across its
// 1'-11 3/8" neighbour's, both on the stepped-down row). A stepped-down
// figure wider than its own run stands one plate further out, 26 rather than
// 10, clear of the row the fitting figures use; one that fits stays at 10.
// THE SECOND ROW IS EARNED (jb, 27 Nov 2026: "the SMALLER 5 1/2" 3 1/2" etc
// dimensions go too far up or too far down away from the dimension"). A
// figure too wide even stepped down stays on the close row unless a plate
// already drawn this paint is in the way (jb, 25 Nov: a 15/16" piece beside
// its 1'-11 3/8" neighbour); only then does it stand a row further out.
suite('drawDimension2D', 'an overflowing figure with nothing beside it stays close to its line', R => {
  const OVER = { start: { x: 0, z: 0 }, end: { x: 0.3, z: 0 } };
  expect('on the close row, no env list', dimLabelAt(R, OVER)[1], 329);
  expect('on the close row, empty list', dimLabelAt(R, OVER, { ...dimEnv, placedPlates: [] })[1], 329);
  expect('still centred on its run', dimLabelAt(R, OVER)[0], 401.5);
  expect('on a sheet, away from the ticks', dimLabelAt(R, OVER, { ...dimEnv, atLine: true, placedPlates: [] })[1], 310);
});

suite('drawDimension2D', 'an overflowing figure steps a row out only past a figure in the way', R => {
  const OVER = { start: { x: 0, z: 0 }, end: { x: 0.3, z: 0 } };
  // A neighbour stepped down and outboard on the same row, just to the right.
  const NEXT = { start: { x: 0.3, z: 0 }, end: { x: 3.5, z: 0 } };
  const placedPlates = [];
  const env = { ...dimEnv, placedPlates };
  dimLabelAt(R, NEXT, env);
  expect('the neighbour is recorded', placedPlates.length, 1);
  expect('a second row off the line', dimLabelAt(R, OVER, env)[1], 345);
  expect('on a sheet, away from the ticks', dimLabelAt(R, OVER, { ...dimEnv, atLine: true, placedPlates: (() => {
    const p = []; dimLabelAt(R, NEXT, { ...dimEnv, atLine: true, placedPlates: p }); return p; })() })[1], 326);
  expect('in paper units', dimLabelAt(R, OVER, { ...dimEnv, atLine: true, inkScale: 2, placedPlates: (() => {
    const p = []; dimLabelAt(R, NEXT, { ...dimEnv, atLine: true, inkScale: 2, placedPlates: p }); return p; })() })[1], 352);
  // A figure far along the line is no obstacle.
  const far = [];
  dimLabelAt(R, { start: { x: 20, z: 0 }, end: { x: 23.2, z: 0 } }, { ...dimEnv, placedPlates: far });
  expect('a figure far away leaves it on the close row', dimLabelAt(R, OVER, { ...dimEnv, placedPlates: far })[1], 329);
});

// AND IT IS STILL PRINTED. Stepping down is not hiding: a figure too big
// even at the small size still goes on the sheet, because an overflowing
// number tells a drafter to change his scale and a missing one tells him
// nothing.
suite('drawDimension2D', 'a run too tight even for the small size still prints', R => {
  const ctx = recordingCtx();
  R.drawDimension2D(ctx, toS, { start: { x: 0, z: 0 }, end: { x: 0.2, z: 0 } }, {}, dimEnv);
  expect('the figure is drawn', calls(ctx, 'fillText').length, 1);
  expect('at the stepped-down size', sets(ctx, 'font').pop(), TIGHT_8);
});

suite('drawDimension2D', 'both ends carry an arrowhead', R => {
  const ctx = recordingCtx();
  R.drawDimension2D(ctx, toS, { start: { x: 0, z: 0 }, end: { x: 10, z: 0 } }, {}, dimEnv);
  expect('two filled heads', count(ctx, 'fill'), 2);
});

suite('drawDimension2D', 'preview and selected wear their own colours', R => {
  const colourOf = options => {
    const ctx = recordingCtx();
    R.drawDimension2D(ctx, toS, { start: { x: 0, z: 0 }, end: { x: 10, z: 0 } }, options, dimEnv);
    return sets(ctx, 'strokeStyle');
  };
  expect('plain', colourOf({}).includes('#233'), true);
  expect('preview', colourOf({ preview: true }).includes('#39f'), true);
  expect('selected', colourOf({ selected: true }).includes('#f60'), true);
  // jb, 27 Dec 2026: "maybe a blue line, but don't change thickness".
  expect('and selected draws no halo behind it', colourOf({ selected: true }).includes('#fd8'), false);
  const weightsOf = options => {
    const ctx = recordingCtx();
    R.drawDimension2D(ctx, toS, { start: { x: 0, z: 0 }, end: { x: 10, z: 0 } }, options, dimEnv);
    return sets(ctx, 'lineWidth').join();
  };
  expect('nor any heavier line', weightsOf({ selected: true }), weightsOf({}));
});

// ── dimensionDividePoints2D ── (jb, 10 Nov: "place a 'midpoint snap' on
// the dimension line ... DEFAULT (2 PIECES) can change to 3, 4, 5, or
// whatever number")
suite('dimensionDividePoints2D', 'no key is the one midpoint, on the measured span', R => {
  const pts = R.dimensionDividePoints2D({ start: { x: 0, z: -3 }, end: { x: 10, z: -3 } });
  expect('one point', pts.length, 1);
  expect('at the middle', JSON.stringify([pts[0].x, pts[0].z]), '[5,-3]');
});

suite('dimensionDividePoints2D', 'N pieces are N-1 equal divisions, 1 is none, junk reads as two', R => {
  const dim = divide => ({ start: { x: 0, z: 0 }, end: { x: 8, z: 4 }, divide });
  const flat = list => JSON.stringify(list.map(p => [p.x, p.z]));
  expect('four pieces', flat(R.dimensionDividePoints2D(dim(4))), '[[2,1],[4,2],[6,3]]');
  expect('one piece', R.dimensionDividePoints2D(dim(1)).length, 0);
  expect('a string number', flat(R.dimensionDividePoints2D(dim('3'))), '[[2.6666666666666665,1.3333333333333333],[5.333333333333333,2.6666666666666665]]');
  expect('zero reads as two', flat(R.dimensionDividePoints2D(dim(0))), '[[4,2]]');
  expect('a fraction reads as two', flat(R.dimensionDividePoints2D(dim(2.5))), '[[4,2]]');
  expect('no record is no points', R.dimensionDividePoints2D(null).length, 0);
});

// ── TEXT PUT BY HAND (jb, 30 Nov 2026: "click on dim text that is in a bad
// spot and move the text to a better location") ──
// toS is 10 px a foot, +z down the screen: a 10' run along +x draws its
// line 19 px below, its middle at (450, 319), and +off runs down the screen.
suite('dimensionTextAt2D', 'two finite numbers or nothing', R => {
  expect('none', R.dimensionTextAt2D({}), null);
  expect('junk', R.dimensionTextAt2D({ textAt: { along: 'x', off: 1 } }), null);
  expect('kept', JSON.stringify(R.dimensionTextAt2D({ textAt: { along: '2', off: -3 } })), '{"along":2,"off":-3}');
  expect('no record', R.dimensionTextAt2D(null), null);
});
suite('dimensionPart2D', 'the ticks and the pointing lines take their own size, the line stands', R => {
  expect('none', R.dimensionPart2D({}, 'tickSize'), 1);
  expect('kept', R.dimensionPart2D({ lineLen: 0.5 }, 'lineLen'), 0.5);
  expect('out of range', R.dimensionPart2D({ tickSize: 9 }, 'tickSize'), 1);
  const drawn = extra => {
    const ctx = recordingCtx();
    R.drawDimension2D(ctx, toS, { start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, ...extra }, {}, { ...dimEnv, dimStyle: 'archicad' });
    return { from: calls(ctx, 'moveTo'), to: calls(ctx, 'lineTo') };
  };
  const plain = drawn({}), half = drawn({ lineLen: 0.5, tickSize: 0.5 });
  const len = (d, i) => Math.hypot(d.to[i][0] - d.from[i][0], d.to[i][1] - d.from[i][1]);
  // moveTo/lineTo in order: two pointing lines, the line itself, two ticks.
  expect('the pointing line loses half its 19 px', Math.abs(len(plain, 0) - len(half, 0) - 9.5) < 1e-6, true);
  expect('its end on the line stands', String(half.to[0]), String(plain.to[0]));
  expect('the line itself stands', String([half.from[2], half.to[2]]), String([plain.from[2], plain.to[2]]));
  expect('the tick is half', Math.abs(len(half, 3) * 2 - len(plain, 3)) < 1e-6, true);
});
suite('dimensionTextSize2D', 'its own size, a quarter to four times, else 1', R => {
  expect('none', R.dimensionTextSize2D({}), 1);
  expect('kept', R.dimensionTextSize2D({ textSize: 1.5 }), 1.5);
  expect('too small', R.dimensionTextSize2D({ textSize: 0.1 }), 1);
  expect('too big', R.dimensionTextSize2D({ textSize: 5 }), 1);
  expect('no record', R.dimensionTextSize2D(null), 1);
});
suite('dimensionTextFrame2D', 'along the record, off toward the side the line stands', R => {
  const f = R.dimensionTextFrame2D(toS, { start: { x: 0, z: 0 }, end: { x: 10, z: 0 } });
  expect('along', JSON.stringify(f.alongS), '{"x":10,"y":0}');
  expect('off is down the screen, where the line stands', JSON.stringify(f.offS), '{"x":0,"y":10}');
  const back = R.dimensionTextFrame2D(toS, { start: { x: 10, z: 0 }, end: { x: 0, z: 0 } });
  expect('drawn the other way, off follows its line up', JSON.stringify(back.offS), '{"x":0,"y":-10}');
  expect('no length, no frame', R.dimensionTextFrame2D(toS, { start: { x: 1, z: 1 }, end: { x: 1, z: 1 } }), null);
});
suite('drawDimension2D', 'a figure put by hand stands where it was put, with a leader to its line', R => {
  const draw = extra => {
    const ctx = recordingCtx();
    const env = { ...dimEnv, textPlates: [] };
    R.drawDimension2D(ctx, toS, { start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, ...extra }, {}, env);
    return { ctx, plate: env.textPlates[0] };
  };
  const auto = draw({});
  expect('on its line by itself: x', auto.plate.cx, 450);
  expect('on its line by itself: y', auto.plate.cy, 319);
  expect('no leader by itself', calls(auto.ctx, 'lineTo').some(a => a[0] === 470 && a[1] === 319), false);
  const moved = draw({ textAt: { along: 2, off: 3 } });
  expect('moved: x', moved.plate.cx, 470);
  expect('moved: y', moved.plate.cy, 349);
  expect('the leader ends on the line under it', calls(moved.ctx, 'lineTo').some(a => a[0] === 470 && a[1] === 319), true);
  const bigger = draw({ textSize: 2 });
  expect('its own size doubles the plate', Math.round(bigger.plate.hh), 15);
});

suite('drawDimension2D', 'the divide marks show only where the page asks for them', R => {
  const arcsFor = (env, divide) => {
    const ctx = recordingCtx();
    R.drawDimension2D(ctx, toS, { start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, ...(divide ? { divide } : {}) }, {}, env);
    return calls(ctx, 'arc');
  };
  expect('a sheet draws no ring', arcsFor(dimEnv).length, 0);
  const model = { ...dimEnv, divideTicks: true };
  const rings = arcsFor(model);
  expect('MODEL draws one ring for the midpoint', rings.length, 1);
  expect('on the measured span, not the stood-off line', JSON.stringify([rings[0][0], rings[0][1]]), '[450,300]');
  expect('four pieces draw three rings', arcsFor(model, 4).length, 3);
  expect('one piece draws none', arcsFor(model, 1).length, 0);
});

suite('drawDimension2D', 'the label never reads from the left of the sheet', R => {
  // Two dimensions drawn back to back: the text must not flip upside down.
  const angleFor = end => {
    const ctx = recordingCtx();
    R.drawDimension2D(ctx, toS, { start: { x: 0, z: 0 }, end }, {}, dimEnv);
    return calls(ctx, 'rotate')[0][0];
  };
  const rightwards = angleFor({ x: 10, z: 0 });
  const leftwards = angleFor({ x: -10, z: 0 });
  expect('running right, the text is level', rightwards, 0);
  expect('running left, it is levelled too rather than upside down', leftwards, 0);
  const steep = angleFor({ x: 0, z: 10 });
  expect('a vertical dimension stays within a quarter turn', Math.abs(steep) <= Math.PI / 2, true);
});

// ── drawStairs2D: the layer gates, the tread ladder, and the parts ──
const STAIR = { start: { x: 0, y: 0, z: 0 }, widthFt: 3 };
const stairLayout = { risers: 14, riserIn: 7.5 };
const stairParts = over => ({
  runs: [{ start: { x: 0, z: 0 }, dir: { x: 1, z: 0 }, lenFt: 10, treads: 13 }],
  rails: [], landing: null, gap: null,
  walk: [{ x: 0.5, z: 1.5 }, { x: 9.5, z: 1.5 }],
  ...over,
});
const stairsEnv = (over = {}, parts = {}) => ({
  layer: { visible: true, printable: true },
  stairs: [STAIR],
  layoutFor: () => stairLayout,
  partsFor: () => stairParts(parts),
  elev: 0, stairColor: '#5a4', treadRunIn: 10,
  formatInchesOnly: inches => `${inches}"`,
  isPrinting: false,
  ...over,
});

// Each refusal carries its control: the same env with the disqualifying field
// flipped back, proving the fixture would otherwise have drawn. Without that,
// every one of these passes on a painter that has been deleted -- they assert
// an absence, and an absence is what a deleted painter is best at.
const stairsPaints = (R, over, stair) => {
  const ctx = recordingCtx();
  R.drawStairs2D(ctx, toS, stairsEnv(over, stair));
  return ctx.tape.length;
};

suite('drawStairs2D', 'a hidden layer paints nothing', R => {
  expect('nothing painted', stairsPaints(R, { layer: { visible: false, printable: true } }), 0);
  expect('but the same stair on a visible layer does',
    stairsPaints(R, { layer: { visible: true, printable: true } }) > 0, true);
});

suite('drawStairs2D', 'a non-printable layer is dropped from a print, not from the screen', R => {
  const onScreen = recordingCtx();
  R.drawStairs2D(onScreen, toS, stairsEnv({ layer: { visible: true, printable: false } }));
  expect('drawn on screen', painted(onScreen), true);
  const printing = recordingCtx();
  R.drawStairs2D(printing, toS, stairsEnv({ layer: { visible: true, printable: false }, isPrinting: true }));
  expect('and dropped from the print', printing.tape.length, 0);
});

suite('drawStairs2D', 'no stairs, nothing drawn', R => {
  expect('nothing painted', stairsPaints(R, { stairs: [] }), 0);
  expect('but the same page with a stair on it draws', stairsPaints(R, {}) > 0, true);
});

suite('drawStairs2D', 'a run draws two stringers and one tread line per tread, nosing included', R => {
  const ctx = recordingCtx();
  R.drawStairs2D(ctx, toS, stairsEnv({}, { runs: [{ start: { x: 0, z: 0 }, dir: { x: 1, z: 0 }, lenFt: 10, treads: 13 }] }));
  // Stringers are one path of two lines; treads are one path of treads+1.
  expect('14 tread lines for 13 treads', count(ctx, 'lineTo') >= 14, true);
  expect('the run is stroked', count(ctx, 'stroke') >= 2, true);
});

// ── clipSegToRegion2D: the stair break's line-by-line cut (jb, 16 Nov 2026) ──
const CLIP_SQUARE = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
const clipXs = segs => JSON.stringify(segs.map(([p, q]) => [Math.round(p.x * 100) / 100, Math.round(q.x * 100) / 100]));
suite('clipSegToRegion2D', 'inside keeps the piece in the polygon, invert the pieces outside', R => {
  expect('inside', clipXs(R.clipSegToRegion2D(-5, 5, 15, 5, CLIP_SQUARE, false)), '[[0,10]]');
  expect('outside', clipXs(R.clipSegToRegion2D(-5, 5, 15, 5, CLIP_SQUARE, true)), '[[-5,0],[10,15]]');
  expect('a segment clear of it, kept whole outside', clipXs(R.clipSegToRegion2D(-5, 20, 15, 20, CLIP_SQUARE, true)), '[[-5,15]]');
  expect('and dropped inside', clipXs(R.clipSegToRegion2D(-5, 20, 15, 20, CLIP_SQUARE, false)), '[]');
});

// ── clipSegToCover2D / coverSeen2D: the floor over a stair (jb, 1 Dec 2026) ──
const COVER = {
  floors: [[{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 0, y: 10 }]],
  holes: [[{ x: 5, y: 2 }, { x: 10, y: 2 }, { x: 10, y: 8 }, { x: 5, y: 8 }]],
};
suite('clipSegToCover2D', 'keeps what is off the floor or in its opening, drops what is on the floor', R => {
  expect('across floor, hole and floor', clipXs(R.clipSegToCover2D(-5, 5, 25, 5, COVER)), '[[-5,0],[5,10],[20,25]]');
  expect('a stringer on the opening edge stays', clipXs(R.clipSegToCover2D(6, 2, 9, 2, COVER)), '[[6,9]]');
  expect('wholly under the floor, gone', clipXs(R.clipSegToCover2D(12, 5, 18, 5, COVER)), '[]');
  expect('no cover, whole', clipXs(R.clipSegToCover2D(-5, 5, 25, 5, null)), '[[-5,25]]');
});
suite('coverSeen2D', 'a point is seen off the floor, in an opening or on its edge', R => {
  expect('off the floor', R.coverSeen2D(COVER, -1, 5), true);
  expect('in the opening', R.coverSeen2D(COVER, 7, 5), true);
  expect('on the opening edge', R.coverSeen2D(COVER, 7, 2), true);
  expect('on the floor', R.coverSeen2D(COVER, 15, 5), false);
  expect('no cover', R.coverSeen2D(null, 15, 5), true);
});

suite('drawStairs2D', 'a break clips the treads to its side and draws the Z once', R => {
  // Region: the first half of the 10 ft run (x 0..5), z band wide of the stair.
  const region = [{ x: -1, z: -3 }, { x: 5, z: -3 }, { x: 5, z: 3 }, { x: -1, z: 3 }];
  const line = [{ x: 5, z: -2 }, { x: 4.8, z: -0.2 }, { x: 5.2, z: 0.2 }, { x: 5, z: 2 }];
  const run = { start: { x: 0, z: 0 }, dir: { x: 1, z: 0 }, lenFt: 10, treads: 11 };
  const xsOf = brk => {
    const ctx = recordingCtx();
    R.drawStairs2D(ctx, toS, stairsEnv({ treadRunIn: 12, breakFor: () => brk }, { runs: [run] }));
    return ctx;
  };
  const whole = xsOf(null);
  const kept = xsOf({ region, invert: false, line, walk: [{ x: 0.5, z: 0 }, { x: 4, z: 0 }], drawLine: true });
  const other = xsOf({ region, invert: true, line, walk: [{ x: 6, z: 0 }, { x: 9.5, z: 0 }], drawLine: false });
  const maxX = ctx => Math.max(...calls(ctx, 'lineTo').map(c => c[0]));
  const minX = ctx => Math.min(...calls(ctx, 'moveTo').map(c => c[0]));
  expect('whole, the treads reach the far end', maxX(whole) >= toS({ x: 10, y: 0, z: 0 }).x - 0.5, true);
  expect('kept inside, nothing past the break but the Z', maxX(kept) <= toS({ x: 5.2, y: 0, z: 0 }).x + 0.5, true);
  expect('kept outside, nothing before the break', minX(other) >= toS({ x: 4.8, y: 0, z: 0 }).x - 0.5, true);
  expect('the Z is drawn where drawLine says', count(kept, 'lineTo') > count(other, 'lineTo') - 20, true);
  const zIn = ctx => calls(ctx, 'lineTo').some(c => Math.abs(c[0] - toS({ x: 4.8, y: 0, z: -0.2 }).x) < 0.01
    && Math.abs(c[1] - toS({ x: 4.8, y: 0, z: -0.2 }).y) < 0.01);
  expect('the Z jog is on the DN side\'s paint', zIn(kept), true);
  expect('and not again on the UP side\'s', zIn(other), false);
});

// A THRESHOLD refusal needs its control more than a plain `=== 0` does, not
// less: `0 < 6` is true for a deleted painter too, so the assertion is
// satisfied by the painter doing nothing at all.
// ── drawStairWidthMarks2D: one figure a flight (jb, 4 Dec 2026) ──
const WSTAIR = { start: { x: 0, y: 0, z: 0 }, widthFt: 3 };
const wRun = (x, z, dx, dz, lenFt, widthFt) => ({ start: { x, z }, dir: { x: dx, z: dz }, lenFt, treads: Math.round(lenFt * 12 / 10), widthFt });
const U_PARTS = { shape: 'U', runs: [wRun(0, 0, 1, 0, 5, 3), wRun(5, 8, -1, 0, 5, 3.5)], middle: wRun(6, 1, 0, 1, 5, 4) };
const widthEnv = (over = {}) => ({
  shown: [{ stair: WSTAIR, role: 'own' }],
  layoutFor: () => stairLayout, partsFor: () => U_PARTS, treadRunIn: 10, stairColor: '#5a4',
  ...over,
});
const figures = ctx => calls(ctx, 'fillText').map(c => c[0]);

suite('drawStairWidthMarks2D', 'going DN every flight says its own width once; a stair below says none', R => {
  const ctx = recordingCtx();
  const marks = R.drawStairWidthMarks2D(ctx, toS, widthEnv());
  expect('top, middle and bottom flight', figures(ctx).join(','), '36,48,42');
  expect('each mark names its flight', marks.map(m => m.leg).join(','), '0,1,2');
  // Each figure in its flight's first tread, DN being up on the floor.
  const top = U_PARTS.runs[0], step = 10 / 12;
  expect('top figure in tread 1', Math.round(marks[0].x), Math.round(toS({ x: top.start.x + 0.5 * step, z: 0 }).x));
  const mid = U_PARTS.middle;
  expect('middle figure in its first tread', Math.round(marks[1].y), Math.round(toS({ x: 0, z: mid.start.z + 0.5 * step }).y));
  const below = recordingCtx();
  R.drawStairWidthMarks2D(below, toS, widthEnv({ shown: [{ stair: WSTAIR, role: 'below' }] }));
  expect('a stair under this floor carries none', count(below, 'fillText'), 0);
});

suite('drawStairWidthMarks2D', 'coming UP: beside UP at the foot, then the first step of each flight above', R => {
  const ctx = recordingCtx();
  const marks = R.drawStairWidthMarks2D(ctx, toS, widthEnv({ shown: [{ stair: WSTAIR, role: 'lands' }] }));
  expect('foot, middle, top', figures(ctx).join(','), '42,48,36');
  // The foot's figure sits in the last tread, UP standing on the floor past
  // it (jb, 21 Dec 2026).
  const foot = U_PARTS.runs[1], step = 10 / 12;
  const want = toS({ x: foot.start.x + foot.dir.x * (foot.lenFt - 0.5 * step), z: foot.start.z });
  expect('foot figure in the last tread', Math.round(marks[0].x), Math.round(want.x));
});

suite('drawStairWidthMarks2D', 'a plate under the figures off DN\'s flight, and only on paper', R => {
  const plain = recordingCtx();
  R.drawStairWidthMarks2D(plain, toS, widthEnv());
  expect('no paper colour, no plate', count(plain, 'fillRect'), 0);
  const paper = recordingCtx();
  R.drawStairWidthMarks2D(paper, toS, widthEnv({ paperColor: '#fff' }));
  expect('middle and bottom flights get one, DN\'s flight not', count(paper, 'fillRect'), 2);
});

suite('drawStairWidthMarks2D', 'a figure not wholly in the floor opening is left out', R => {
  const all = [{ x: 0, y: 0 }, { x: 800, y: 0 }, { x: 800, y: 600 }, { x: 0, y: 600 }];
  const open = recordingCtx();
  R.drawStairWidthMarks2D(open, toS, widthEnv({ coverFor: () => ({ floors: [], holes: [] }) }));
  expect('no floor over it: all three', count(open, 'fillText'), 3);
  const covered = recordingCtx();
  R.drawStairWidthMarks2D(covered, toS, widthEnv({ coverFor: () => ({ floors: [all.map(p => ({ x: (p.x - 400) / 10, z: (p.y - 300) / 10 }))], holes: [] }) }));
  expect('under the floor: none', count(covered, 'fillText'), 0);
});

suite('drawStairs2D', 'a run shorter than a pixel is skipped rather than drawn as a dot', R => {
  const stringersFor = lenFt => {
    const ctx = recordingCtx();
    R.drawStairs2D(ctx, toS, stairsEnv({}, {
      runs: [{ start: { x: 0, z: 0 }, dir: { x: 1, z: 0 }, lenFt, treads: 0 }],
      walk: [{ x: 0, z: 0 }, { x: lenFt * 2, z: 0 }],
    }));
    return calls(ctx, 'lineTo').length;
  };
  expect('no stringers for a sub-pixel run', stringersFor(0.01) < 6, true);
  expect('but a real run draws them', stringersFor(8) >= 6, true);
});

suite('drawStairs2D', 'the tread ladder is spaced by the run increment, not by the tread count', R => {
  const firstGap = treadRunIn => {
    const ctx = recordingCtx();
    R.drawStairs2D(ctx, toS, stairsEnv({ treadRunIn }, {
      runs: [{ start: { x: 0, z: 0 }, dir: { x: 1, z: 0 }, lenFt: 10, treads: 3 }],
    }));
    const xs = calls(ctx, 'moveTo').map(a => a[0]);
    return xs[3] - xs[2];
  };
  expect('a 10in run steps 10in worth of pixels', Math.round(firstGap(10)), Math.round(10 / 12 * 10));
  expect('an 11in run steps further', Math.round(firstGap(11)), Math.round(11 / 12 * 10));
});

suite('drawStairs2D', 'landing, winders and the U gap are each drawn only when present; rails never', R => {
  const strokesFor = parts => {
    const ctx = recordingCtx();
    R.drawStairs2D(ctx, toS, stairsEnv({}, parts));
    return count(ctx, 'stroke');
  };
  const bare = strokesFor({});
  // No handrail on the plan (jb, 21 Dec 2026): a rail path adds nothing.
  expect('a rail path adds no stroke', strokesFor({ rails: [[{ x: 0, z: 0 }, { x: 9, z: 0 }]] }), bare);
  expect('a landing adds strokes', strokesFor({
    landing: { poly: [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 3 }, { x: 0, z: 3 }], winderLines: [] },
  }) > bare, true);
  expect('each winder line adds one more', strokesFor({
    landing: {
      poly: [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 3 }, { x: 0, z: 3 }],
      winderLines: [[{ x: 0, z: 0 }, { x: 3, z: 3 }], [{ x: 0, z: 0 }, { x: 3, z: 1 }]],
    },
  }), strokesFor({
    landing: { poly: [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 3 }, { x: 0, z: 3 }], winderLines: [] },
  }) + 2);
  expect('the U gap adds a stroke', strokesFor({ gap: [{ x: 0, z: 1.5 }, { x: 9, z: 1.5 }] }) > bare, true);
});

// JUST THE WORD (jb, 25 Nov 2026): no riser count or height on the plan --
// that lives on the stair section -- only DN, centred across the flight in
// the floor at the top of the stair, half a tread back from the nosing (jb,
// 21 Dec 2026: "the floor level tread"), turned to run parallel to the treads.
suite('drawStairs2D', 'the plan says DN and nothing else, on the floor at the top, along the treads', R => {
  const ctx = recordingCtx();
  R.drawStairs2D(ctx, toS, stairsEnv());
  expect('one label', count(ctx, 'fillText'), 1);
  expect('the bare word', calls(ctx, 'fillText')[0][0], 'DN');
  expect('centred on its own point', calls(ctx, 'fillText')[0][1], 0);
  const at = calls(ctx, 'translate')[0];
  const step = 10 / 12;
  const want = toS({ x: -step / 2, z: 0 });
  expect('half a tread back from the top nosing', Math.abs(at[0] - want.x) < 0.01, true);
  expect('and the middle of the stair width', Math.abs(at[1] - want.y) < 0.01, true);
  // The flight runs along x, so its treads run along z: a quarter turn.
  expect('turned parallel to the treads', Math.abs(Math.abs(calls(ctx, 'rotate')[0][0]) - Math.PI / 2) < 1e-6, true);
});

suite('drawStairs2D', 'the word is levelled rather than drawn upside down', R => {
  // The painter turns an upside-down label by adding a half turn, so the
  // angle it ends on may be a full turn away from zero -- 2pi reads upright.
  // Upright is therefore "within a quarter turn once the full turns are
  // taken out", not "equal to zero".
  const uprightness = dir => {
    const ctx = recordingCtx();
    R.drawStairs2D(ctx, toS, stairsEnv({}, { runs: [{ start: { x: 0, z: 0 }, dir, lenFt: 10, treads: 12 }] }));
    let angle = calls(ctx, 'rotate')[0][0] % (Math.PI * 2);
    if (angle > Math.PI) angle -= Math.PI * 2;
    if (angle <= -Math.PI) angle += Math.PI * 2;
    return Math.abs(angle);
  };
  const quarterTurn = Math.PI / 2 + 1e-9;
  const r = Math.SQRT1_2;
  expect('walking right', uprightness({ x: 1, z: 0 }) <= quarterTurn, true);
  expect('walking left', uprightness({ x: -1, z: 0 }) <= quarterTurn, true);
  expect('walking down the screen', uprightness({ x: 0, z: 1 }) <= quarterTurn, true);
  expect('and up-left, the diagonal case a single half turn has to cover',
    uprightness({ x: -r, z: -r }) <= quarterTurn, true);
});

suite('drawStairs2D', 'the stair wears the colour the page handed it', R => {
  const ctx = recordingCtx();
  R.drawStairs2D(ctx, toS, stairsEnv({ stairColor: '#0f0f0f' }));
  expect('stroke', sets(ctx, 'strokeStyle').includes('#0f0f0f'), true);
  expect('and fill', sets(ctx, 'fillStyle').includes('#0f0f0f'), true);
});

// ── WHICH FLOOR IS LOOKING (Movie, 16 Oct): a stair going DN from here, one
// landing UP here, and one entirely under this floor, lighter and untagged.
suite('drawStairs2D', 'the floor a stair lands on reads it UP, at the foot, the arrow turned round', R => {
  const ctx = recordingCtx();
  R.drawStairs2D(ctx, toS, stairsEnv({ roleFor: () => 'lands' }));
  expect('the tag says UP and nothing else', calls(ctx, 'fillText')[0][0], 'UP');
  // UP stands on the floor half a tread past the foot (jb, 21 Dec 2026:
  // "move the UP to the main floor level (before the first step)").
  const step = 10 / 12;
  const foot = toS({ x: 10 + step / 2, z: 0 });
  const at = calls(ctx, 'translate')[0];
  expect('on the floor before the first step', Math.abs(at[0] - foot.x) < 0.01 && Math.abs(at[1] - foot.y) < 0.01, true);
  // The arrowhead's tip is the last lineTo of the head; it sits at the top of
  // the walk (walk[0]) rather than at its foot.
  const lineTosAt = (c, p) => calls(c, 'lineTo').filter(a => a.length === 2
    && Math.abs(a[0] - toS(p).x) < 0.01 && Math.abs(a[1] - toS(p).y) < 0.01).length;
  expect('and the arrow points up the stair', lineTosAt(ctx, { x: 0.5, z: 1.5 }), 1);
  // THE WALK LINE STOPS SHORT OF THE WIDTH: the foot of the walk is cut
  // back one tread, the last, where MODEL's width figure sits.
  expect('the walk line no longer reaches the foot', lineTosAt(ctx, { x: 9.5, z: 1.5 }), 0);
  expect('it stops one tread short', lineTosAt(ctx, { x: 9.5 - step, z: 1.5 }), 1);
  const own = recordingCtx();
  R.drawStairs2D(own, toS, stairsEnv({ roleFor: () => 'own' }));
  expect('its own floor still reads DN', calls(own, 'fillText')[0][0], 'DN');
  // THE WALK LINE ITSELF ENDS AT THE FOOT, so one lineTo there is the line;
  // the arrowhead's tip is a second.
  expect('with the arrowhead at the foot of the walk', lineTosAt(own, { x: 9.5, z: 1.5 }), 2);
  // ...and its top is cut back one tread, past the width figure in tread 1.
  const moves = calls(own, 'moveTo').filter(a => Math.abs(a[1] - toS({ z: 1.5 }).y) < 0.01).map(a => a[0]);
  expect('the walk starts below the width figure', moves.includes(toS({ x: 0.5 + step }).x), true);
  expect('not at the top tread', moves.includes(toS({ x: 0.5 }).x), false);
  const plain = recordingCtx();
  R.drawStairs2D(plain, toS, stairsEnv());
  expect('and a caller that says nothing gets DN, as before', calls(plain, 'fillText')[0][0], 'DN');
});
suite('drawStairs2D', 'a stair under this floor is drawn lighter, with no walk line and no tag', R => {
  const ctx = recordingCtx();
  R.drawStairs2D(ctx, toS, stairsEnv({ roleFor: () => 'below' }));
  expect('the treads are still drawn', count(ctx, 'stroke') > 0, true);
  expect('at the ghost weight', sets(ctx, 'globalAlpha').some(a => Math.abs(a - 0.45) < 0.01), true);
  expect('with no tag', count(ctx, 'fillText'), 0);
  const own = recordingCtx();
  R.drawStairs2D(own, toS, stairsEnv({ roleFor: () => 'own' }));
  expect('where its own floor draws the walk line too', count(own, 'stroke') > count(ctx, 'stroke'), true);
});

suite('drawStairs2D', 'every stair in the list is drawn, not just the first', R => {
  const ctx = recordingCtx();
  R.drawStairs2D(ctx, toS, stairsEnv({ stairs: [STAIR, { ...STAIR, start: { x: 20, y: 0, z: 0 } }] }));
  expect('two DN labels', count(ctx, 'fillText'), 2);
});

// ── drawFixture2D: fifteen kinds down one ladder ──
// The frame is the identity, so "along" and "across" arrive at toS as x and z
// and every assertion below is in plain feet.
const fixtureGeo = over => ({
  frame: { at: (along, across) => ({ x: along, z: across }) },
  alongStart: 0, alongEnd: 4, backOff: 0, frontOff: 2,
  tub: false, tubAlongStart: 0, tubAlongEnd: 5,
  center: { x: 2, z: 1 }, faucetAlong: 0.4, decks: [], wall: null,
  ...over,
});
const fixtureEnv = (over = {}, geo = {}) => ({
  fixtureGeometry: () => fixtureGeo(geo),
  FIXTURE_COLOR: '#4a6', COUNTER_OVERHANG_FT: 0.1, fixtureFill: '#0f0f0f',
  CLOSET_WALL_FT: 0.29, CLOSET_ROD_FT: 1, CLOSET_SHELF_FT: 1.5, CLOSET_CLOTHES_FT: 1.83,
  closetDoorFor: () => ({ widthFt: 2 }),
  wallCross: () => null, wallFrame: () => ({ totalFt: 0.46 }), walls: [],
  ...over,
});
const KINDS = ['cabinet', 'vanity', 'sink', 'stove', 'fridge', 'washer', 'dryer', 'dish',
  'island', 'pantry', 'closet', 'toilet', 'tub', 'shower', 'stall',
  // Movie's kitchen pieces (9 Oct).
  'sinkbase', 'drawerbase', 'doorbase', 'tallcab', 'fridge30'];

// What a kind actually painted: the drawing operations in order, WITH their
// arguments rounded to the tenth of a pixel. An op tally alone is too coarse
// to be a picture -- a toilet and a tub both come out "one rect, one oval" and
// differ only in where they put them, so counting ops alone reported them as
// the same drawing when they are not.
const signature = (R, kind, over, geo) => {
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, { kind }, {}, null, fixtureEnv(over, geo));
  return ctx.tape.filter(e => e.op !== 'set').map(e => {
    const args = (e.args || []).map(a => (typeof a === 'number' ? Math.round(a * 10) / 10 : String(a)));
    return `${e.op}(${args.join(',')})`;
  }).join(' ');
};

suite('drawFixture2D', 'a fixture with no geometry paints nothing', R => {
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, { kind: 'sink' }, {}, null, fixtureEnv({ fixtureGeometry: () => null }));
  expect('nothing painted', ctx.tape.length, 0);
  const withGeo = recordingCtx();
  R.drawFixture2D(withGeo, toS, { kind: 'sink' }, {}, null, fixtureEnv());
  expect('but the same sink with geometry does', withGeo.tape.length > 0, true);
});

suite('drawFixture2D', 'every kind paints something', R => {
  const silent = KINDS.filter(kind => {
    const ctx = recordingCtx();
    R.drawFixture2D(ctx, toS, { kind }, {}, null, fixtureEnv());
    return !painted(ctx);
  });
  expect('no kind draws a blank', silent.join(',') || 'none', 'none');
});

// Two groups share a branch deliberately: the four appliances are one box
// that differs only by its letter, and a stall IS a shower. Those pairs are
// listed rather than asserted apart -- and listed here so that if one of them
// ever grows its own drawing, this check says so instead of quietly allowing
// it.
const SAME_BY_DESIGN = [['fridge', 'fridge30', 'washer', 'dryer', 'dish'], ['shower', 'stall'],
  // A base cabinet in plan is its box and its counter edge, whatever is
  // behind its doors -- the drawers show in elevation, not on the floor plan.
  ['cabinet', 'drawerbase', 'doorbase'],
  // The two pedestal sinks are one drawing at two widths.
  ['pedestal', 'pedestal30']];

suite('drawFixture2D', 'no two kinds paint the same picture, bar the ones that share a branch', R => {
  // The ladder's real risk: drop a branch and that kind silently collapses
  // onto the bare carcass every kind starts from. Equal signatures is what
  // that looks like from outside.
  const groupOf = kind => SAME_BY_DESIGN.findIndex(g => g.includes(kind));
  const seen = new Map();
  const collisions = [];
  KINDS.forEach(kind => {
    const sig = signature(R, kind);
    const prior = seen.get(sig);
    // The appliances differ by letter, so their signatures differ too; only a
    // genuinely identical drawing lands here.
    if (prior !== undefined && !(groupOf(kind) >= 0 && groupOf(kind) === groupOf(prior))) {
      collisions.push(`${prior}=${kind}`);
    } else if (prior === undefined) {
      seen.set(sig, kind);
    }
  });
  expect('each kind is distinguishable', collisions.join(', ') || 'none', 'none');
});

// The two checks below assert that two fixtures draw the SAME thing, and an
// equality holds trivially when both sides are nothing: delete the painter and
// every signature is the empty string, so `stall === shower` passes while the
// drawing is gone. That is a third species of vacuous check, distinct from the
// absence-assertions above and more deceptive -- this one reads as a strong
// structural claim.
//
// The control is a differential rather than a length threshold: the same
// signature function must also tell a stall APART from a sink. That proves it
// discriminates at all, which a "not empty" assertion does not, and it needs
// no magic number.
suite('drawFixture2D', 'a stall is drawn exactly as a shower is', R => {
  const stall = signature(R, 'stall');
  expect('the same pan, curb and drain', stall, signature(R, 'shower'));
  expect('and the signature is not blind -- a sink differs', stall === signature(R, 'sink'), false);
});

suite('drawFixture2D', 'the four appliances are one box that differs only by its letter', R => {
  // The fridge measures its word to stand it inside its front edge.
  const withoutLetter = kind => signature(R, kind).replace(/ measureText\([^)]*\)/g, '')
    .replace(/fillText\([^)]*\)/, 'fillText(LETTER)');
  expect('washer matches fridge', withoutLetter('washer'), withoutLetter('fridge'));
  expect('dryer matches fridge', withoutLetter('dryer'), withoutLetter('fridge'));
  // THE DW IS UNDER THE COUNTERTOP (jb, 2 Dec 2026): the same box, but
  // drawn in the light dotted under-counter line, so it differs on purpose.
  expect('dishwasher is drawn apart from the fridge', withoutLetter('dish') === withoutLetter('fridge'), false);
  expect('and the box is a real box -- a sink is not one of them',
    withoutLetter('fridge') === withoutLetter('sink'), false);
});

suite('drawFixture2D', 'the four appliances carry their own letters', R => {
  const letterFor = kind => {
    const ctx = recordingCtx();
    R.drawFixture2D(ctx, toS, { kind }, {}, null, fixtureEnv());
    return calls(ctx, 'fillText').map(a => a[0]).join('');
  };
  expect('a fridge', letterFor('fridge'), 'REF');
  expect('a washer', letterFor('washer'), 'W');
  expect('a dryer', letterFor('dryer'), 'D');
  expect('a dishwasher', letterFor('dish'), 'DW');
});

suite('drawFixture2D', 'the dishwasher box is dashed and thinner, the fridge solid (jb, 2 Dec 2026)', R => {
  const dashesOf = kind => {
    const ctx = recordingCtx();
    R.drawFixture2D(ctx, toS, { kind }, {}, null, fixtureEnv());
    return calls(ctx, 'setLineDash').filter(a => a[0] && a[0].length).length;
  };
  expect('the DW dashes its box', dashesOf('dish') > 0, true);
  expect('the fridge does not', dashesOf('fridge'), 0);
});

// Movie, 24 Oct: "can the fridge size mark be brought to the front edge of
// the fridge". A 6 ft deep box: y 300 (wall) to 360 (front), its inner
// front line at 358.5, its middle y 330.
suite('drawFixture2D', 'the fridge says REF just inside its front line; a washer keeps its letter in the middle', R => {
  // 8 ft long since 4 Dec 2026, so the front has room for REF beside the
  // width mark at its front left (a narrow box puts REF in its middle).
  const geo = { alongEnd: 8, frontOff: 6, center: { x: 4, z: 3 } };
  // Since 4 Dec 2026 the word is written along the front: translated to
  // its spot and turned, so the spot is the translate.
  const at = kind => {
    const ctx = recordingCtx();
    R.drawFixture2D(ctx, toS, { kind }, {}, null, fixtureEnv({}, geo));
    const a = calls(ctx, 'translate').slice(-1)[0];
    return { x: Math.round(a[0] * 10) / 10, y: Math.round(a[1] * 10) / 10 };
  };
  const ref = at('fridge');
  expect('REF is across the middle of the front', ref.x, 440);
  expect('REF sits by the front, inside the inner line', ref.y > 345 && ref.y < 358.5, true);
  expect('a washer\'s W stays in the middle', JSON.stringify(at('washer')), JSON.stringify({ x: 440, y: 330 }));
});

// jb, 4 Dec 2026: "can the REF. on the frige ... go the direction of the ref
// front". A fridge against a side wall, its front running up and down the
// page: REF turns a quarter to run with that front, never upside down, and
// still stands just inside it. A level fridge's REF is not turned.
suite('drawFixture2D', 'REF and the appliance letters run along the front, upright', R => {
  const turnOf = (kind, frame, geo) => {
    const ctx = recordingCtx();
    R.drawFixture2D(ctx, toS, { kind }, {}, null, fixtureEnv({}, { frame, ...geo }));
    const t = calls(ctx, 'translate').slice(-1)[0];
    return { turn: calls(ctx, 'rotate').slice(-1)[0][0], at: { x: t[0], y: t[1] } };
  };
  const level = turnOf('fridge', { at: (a, c) => ({ x: a, z: c }) }, {});
  expect('a level fridge: REF level', level.turn, 0);
  // Along runs down the page, the front 6 ft out to the left.
  const side = { at: (a, c) => ({ x: -c, z: a }) };
  const geo = { alongEnd: 8, frontOff: 6, center: { x: -3, z: 4 } };
  const up = turnOf('fridge', side, geo);
  expect('a side-wall fridge: REF a quarter turn', Math.abs(Math.abs(up.turn) - Math.PI / 2) < 1e-9, true);
  expect('read from the bottom up, never upside down', up.turn < 0, true);
  expect('by the front, inside its inner line', up.at.x > 341.5 && up.at.x < 355, true);
  expect('the washer turns the same way', turnOf('washer', side, geo).turn, up.turn);
  // A front running right to left still reads left to right.
  // Too narrow for REF beside the width mark: REF in the box's middle.
  const narrow = turnOf('fridge', side, { frontOff: 6, center: { x: -3, z: 2 } });
  expect('a narrow fridge: REF in its middle', `${narrow.at.x},${narrow.at.y}`, '370,320');
  const back = turnOf('dryer', { at: (a, c) => ({ x: -a, z: -c }) }, {});
  expect('a fridge facing up the page: D level, not upside down', back.turn, 0);
});

// ── Movie's traced bath fixtures (9 Oct) ──
// The toilet is its own outline: no clearance box round it. A vanity and a
// tub keep their box. The box starts at P(a0, cBack) = toS(0,0) = (400,300).
const startsAtBoxCorner = (R, kind, geo) => {
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, { kind }, {}, null, fixtureEnv({}, geo));
  return calls(ctx, 'moveTo').some(([x, y]) => Math.abs(x - 400) < 0.01 && Math.abs(y - 300) < 0.01);
};
suite('drawFixture2D', 'a toilet draws its bowl and tank, not a box', R => {
  expect('no box round the toilet', startsAtBoxCorner(R, 'toilet'), false);
  expect('and the check is not blind -- a vanity has its box', startsAtBoxCorner(R, 'vanity'), true);
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, { kind: 'toilet' }, {}, null, fixtureEnv({}, { alongStart: 0, alongEnd: 20 / 12, frontOff: 28 / 12 }));
  const xs = calls(ctx, 'lineTo').map(a => a[0]);
  // 18" wide at full size, centred on a 20" record: 1" clear each side.
  expect('18 inches wide', Math.round((Math.max(...xs) - Math.min(...xs)) / 10 * 12), 18);
});

suite('drawFixture2D', 'the tub drain sits at the faucet end', R => {
  // The drain is the small closed ring; its x says which end it is at.
  const drainX = faucetAlong => {
    const ctx = recordingCtx();
    R.drawFixture2D(ctx, toS, { kind: 'tub' }, {}, null,
      fixtureEnv({}, { tub: true, tubAlongStart: 0, tubAlongEnd: 5, frontOff: 2.5, faucetAlong }));
    const moves = calls(ctx, 'moveTo');
    return moves[moves.length - 1][0];
  };
  expect('faucet at the start: drain near the start', drainX(0.4) < 425, true);
  expect('faucet at the end: drain near the end', drainX(4.6) > 425, true);
});

// ── The WC floor: 1'-0" tile ──
const G2 = (() => {
  const w = {};
  new Function('window', fs.readFileSync(path.join(__dirname, '..', 'geometry-2d.js'), 'utf8'))(w);
  return w.DraftGeometry2D;
})();
const W = (id, x0, z0, x1, z1) => ({ id, start: { x: x0, z: z0 }, end: { x: x1, z: z1 } });
// A 20' x 20' house with a 6' x 9' room standing loose inside it.
const HOUSE = [W('n', 0, 0, 20, 0), W('e', 20, 0, 20, 20), W('s', 20, 20, 0, 20), W('w', 0, 20, 0, 0)];
const BATH = [W('b1', 2, 2, 8, 2), W('b2', 8, 2, 8, 11), W('b3', 8, 11, 2, 11), W('b4', 2, 11, 2, 2)];
const at = (x, z) => () => ({ center: { x, z } });
const tileEnv = over => ({
  walls: [...HOUSE, ...BATH], fixtures: [{ kind: 'toilet', wallId: 'b2' }],
  fixtureGeometry: at(5, 6), roomLoops: G2.roomLoops,
  wallFrame: () => ({ totalFt: 0 }), tileColor: '#abcdef', ...over,
});

suite('wetRoomLoops', 'the room round a toilet is the bathroom, not the house', R => {
  const loops = R.wetRoomLoops([...HOUSE, ...BATH], [{ kind: 'toilet', wallId: 'b2' }], at(5, 6), G2.roomLoops);
  expect('one room', loops.length, 1);
  expect('the 6 x 9 one', Math.round(loops[0].area), 54);
  expect('a sink makes no wet room',
    R.wetRoomLoops([...HOUSE, ...BATH], [{ kind: 'sink', wallId: 'b2' }], at(5, 6), G2.roomLoops).length, 0);
  expect('a tub does',
    R.wetRoomLoops([...HOUSE, ...BATH], [{ kind: 'tub', wallId: 'b2' }], at(5, 6), G2.roomLoops).length, 1);
});

// EVERY WC IN 1 FT TILE (jb, 11 Dec 2026): the rooms the plan and the 3D
// tile, as TILE room shapes.
suite('wcTileRooms', 'the WC round a toilet, a WC tag, its own shape, and the drafter\'s flooring wins', R => {
  const base = { walls: [...HOUSE, ...BATH], fixtureGeometry: at(5, 6), roomLoops: G2.roomLoops };
  const toilet = R.wcTileRooms({ ...base, fixtures: [{ kind: 'toilet', wallId: 'b2' }] });
  expect('a toilet: one room', toilet.length, 1);
  expect('laying TILE', toilet[0].flooring.type, 'tile');
  expect('the 6 x 9 one, its corners', toilet[0].points.length, 4);
  expect('a sink: none', R.wcTileRooms({ ...base, fixtures: [{ kind: 'sink', wallId: 'b2' }] }).length, 0);
  expect('a WC tag with no fixture: one',
    R.wcTileRooms({ ...base, tags: [{ name: 'WC 2', at: { x: 5, z: 6 } }] }).length, 1);
  expect('a BEDROOM tag: none',
    R.wcTileRooms({ ...base, tags: [{ name: 'BEDROOM 2', at: { x: 5, z: 6 } }] }).length, 0);
  const own = [{ x: 2.5, z: 2.5 }, { x: 7.5, z: 2.5 }, { x: 7.5, z: 10.5 }, { x: 2.5, z: 10.5 }];
  const shaped = R.wcTileRooms({ ...base, fixtures: [{ kind: 'toilet', wallId: 'b2' }], tags: [{ name: 'WC', at: { x: 5, z: 6 }, points: own }] });
  expect('a shaped WC tag: its own shape, the wall loop not twice', shaped.length, 1);
  expect('the tag\'s corner', shaped[0].points[0].x, 2.5);
  expect('a tag laying CARPET keeps its room', R.wcTileRooms({ ...base, fixtures: [{ kind: 'toilet', wallId: 'b2' }],
    tags: [{ name: 'WC', at: { x: 5, z: 6 }, points: own, flooring: { type: 'carpet' } }] }).length, 0);
  expect('a toilet out in the 400 sq ft house: none',
    R.wcTileRooms({ walls: HOUSE, roomLoops: G2.roomLoops, fixtureGeometry: at(15, 15), fixtures: [{ kind: 'toilet', wallId: 'n' }] }).length, 0);
});

suite('drawWetFloors2D', 'a foot grid, in the faint ink, clipped to the room', R => {
  const ctx = recordingCtx();
  R.drawWetFloors2D(ctx, toS, tileEnv());
  expect('clipped', count(ctx, 'clip'), 1);
  expect('in the tile ink', sets(ctx, 'strokeStyle').includes('#abcdef'), true);
  // 6' x 9' from a face at 0: joints at 0..6 one way and 0..9 the other
  // (the first moveTo is the clip path's).
  expect('7 + 10 joint lines', count(ctx, 'moveTo') - 1, 17);
  const none = recordingCtx();
  R.drawWetFloors2D(none, toS, tileEnv({ fixtures: [{ kind: 'vanity', wallId: 'b2' }] }));
  expect('and no tile without a toilet, tub or shower', none.tape.length, 0);
});

suite('drawWetFloors2D', 'the first joint is a tile off the finished face', R => {
  const ctx = recordingCtx();
  R.drawWetFloors2D(ctx, toS, tileEnv({ wallFrame: () => ({ totalFt: 0.5 }) }));
  // Walls 6" thick: the face is 3" in, so joints land at 2.25, 3.25 ... both
  // ways. The grid is laid off the 9' side (x = 2), so the joints across it
  // start on the x = 8 side and the joints along it on the z = 2 side.
  const frac = v => Math.round(((v % 1) + 1) % 1 * 100) / 100;
  const starts = calls(ctx, 'moveTo').slice(1).map(([x, y]) => ({ x: (x - 400) / 10, z: (y - 300) / 10 }));
  const across = starts.filter(p => Math.abs(p.x - 8) < 1e-6).map(p => frac(p.z));
  const along = starts.filter(p => Math.abs(p.z - 2) < 1e-6).map(p => frac(p.x));
  expect('joints one way', across.length > 3 && across.every(f => f === 0.25), true);
  expect('and the other', along.length > 3 && along.every(f => f === 0.25), true);
});

// SQUARE TO THE ROOM, NOT TO ITS LONGEST WELD (Movie, 20 Oct: "the flooring
// in the washroom changed to not being straight after i rotated 90 degrees"
// -- "its lik 87"). b3 stops 6" short of b4, so the welded corner leaves the
// west side of the loop running (2.5, 11) to (2, 2): 9'-0 1/8", a hair longer
// than the true 9' wall, and 3 degrees off square. The grid used to take it.
suite('drawWetFloors2D', 'a crooked weld does not turn the grid; neither does a quarter turn', R => {
  const crooked = [W('b1', 2, 2, 8, 2), W('b2', 8, 2, 8, 11), W('b3', 8, 11, 2.5, 11), W('b4', 2, 11, 2, 2)];
  const square = (walls, at0) => {
    const ctx = recordingCtx();
    R.drawWetFloors2D(ctx, toS, tileEnv({ walls: [...HOUSE, ...walls], fixtureGeometry: at0 }));
    const m = calls(ctx, 'moveTo').slice(1), l = calls(ctx, 'lineTo').slice(-m.length);
    return m.length > 4 && m.every(([x, y], i) => Math.abs(x - l[i][0]) < 1e-6 || Math.abs(y - l[i][1]) < 1e-6);
  };
  expect('every joint square to the sheet', square(crooked, at(5, 6)), true);
  // A QUARTER TURN, (x, z) -> (-z, x): the same room lying the other way.
  const turn = w => ({ ...w, start: { x: -w.start.z, z: w.start.x }, end: { x: -w.end.z, z: w.end.x } });
  const turnedHouse = HOUSE.map(turn);
  const ctx = recordingCtx();
  R.drawWetFloors2D(ctx, toS, tileEnv({ walls: [...turnedHouse, ...crooked.map(turn)], fixtureGeometry: at(-6, 5) }));
  const m = calls(ctx, 'moveTo').slice(1), l = calls(ctx, 'lineTo').slice(-m.length);
  expect('and still square once turned',
    m.length > 4 && m.every(([x, y], i) => Math.abs(x - l[i][0]) < 1e-6 || Math.abs(y - l[i][1]) < 1e-6), true);
});

// THE VOTE ITSELF: the room's four square sides out-vote one long crooked one.
suite('squareSideOf', 'the side the tile lies square to is a true wall, not the longest weld', R => {
  // (2.5, 11) -> (2, 2) is the longest edge, and 3 degrees off square.
  const room = [{ x: 2, z: 2 }, { x: 8, z: 2 }, { x: 8, z: 11 }, { x: 2.5, z: 11 }];
  expect('not the crooked edge', R.squareSideOf(room) !== 3, true);
  expect('the 9 ft wall, the longest square one', R.squareSideOf(room), 1);
  // A PLAIN RECTANGLE: its longest side, as before.
  expect('a rectangle lies to its long side',
    [0, 2].includes(R.squareSideOf([{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 4 }, { x: 0, z: 4 }])), true);
});

// ── Kitchen pieces that touch read as one counter (Movie, 9 Oct) ──
// Two DOOR BASEs side by side on one face of one wall: the end they share is
// drawn light, every other edge at full weight. Alone, a piece is all full.
const piece = (id, offset) => ({ id, kind: 'doorbase', wallId: 'w', side: 1, offset, width: 2, depth: 2 });
const jointEnv = (fixtures) => fixtureEnv({
  fixtures,
  fixtureGeometry: f => fixtureGeo({ alongStart: f.offset - 1, alongEnd: f.offset + 1, center: { x: f.offset, z: 1 } }),
});
const lightStrokes = (R, me, all) => {
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, me, {}, null, jointEnv(all));
  return sets(ctx, 'lineWidth').filter(w => w === 0.5).length;
};
suite('drawFixture2D', 'two base cabinets that touch share one light joint line', R => {
  const left = piece('a', 1), right = piece('b', 3), apart = piece('c', 9);
  expect('the left one draws its joint end light', lightStrokes(R, left, [left, right, apart]), 1);
  expect('and so does the right one', lightStrokes(R, right, [left, right, apart]), 1);
  expect('a piece on its own has no light end', lightStrokes(R, apart, [left, right, apart]), 0);
  const other = { ...right, side: -1 };
  expect('nor one whose neighbour is on the wall\'s other face', lightStrokes(R, left, [left, other]), 0);
});

// A press is never exact: a piece pressed within 6" of a neighbour slides
// flush to it, so the joint above melds -- and never into one.
suite('snapCounterOffset', 'a counter piece pressed near another lands flush', R => {
  const run = [{ kind: 'sinkbase', wallId: 'w', side: 1, offset: 4, width: 4 }];
  const near = { kind: 'drawerbase', wallId: 'w', side: 1, width: 2 };
  expect('3" past its end, it slides back to it', R.snapCounterOffset(run, { ...near, offset: 7.25 }), 7);
  expect('and 4" short of the other end, out to that one', R.snapCounterOffset(run, { ...near, offset: 1.33 }).toFixed(2), '1.00');
  expect('a foot away it stays where it was pressed', R.snapCounterOffset(run, { ...near, offset: 8 }), 8);
  expect('nor onto a piece on the other face', R.snapCounterOffset(run, { ...near, side: -1, offset: 7.25 }), 7.25);
  expect('nor does a toilet snap to anything', R.snapCounterOffset(run, { ...near, kind: 'toilet', offset: 7.25 }), 7.25);
  const gap = [...run, { kind: 'doorbase', wallId: 'w', side: 1, offset: 8, width: 2 }];
  expect('a slide that would overlap the next piece is not taken',
    R.snapCounterOffset(gap, { ...near, width: 2.5, offset: 7.4 }), 7.4);
});

// ── ONE COUNTER (Movie, 21 Oct: "make it all join up (and not hang in to
// the wall... meld the COUNTER") ── Two DOOR BASEs side by side against a
// wall along x: the counter is one outline -- no line at their joint, none
// on the wall face -- and its front runs the 1" overhang past theirs.
const meldFrame = { ux: 1, uz: 0, nx: 0, nz: 1, len: 10, startOff: -0.25, endOff: 0.25, at: (a, c) => ({ x: a, z: c }) };
const meldEnv = fixtures => ({
  fixtureGeometry: f => ({ frame: meldFrame, alongStart: f.offset - 1, alongEnd: f.offset + 1, backOff: 0.25, frontOff: 2.25 }),
  wallFrame: () => meldFrame,
  walls: [{ id: 'w', levelId: 3, view: 'plan', start: { x: 0, z: 0 }, end: { x: 10, z: 0 } }],
  COUNTER_OVERHANG_FT: 1 / 12, FIXTURE_COLOR: '#000', hasUppers: () => false, fixtures,
});
// ── THE SIZE MARKS' HELPERS (Movie, 24 Oct) ──
// Where the drafter's left is, which bowl a sink is marked in, and which
// runs a cabinet and its uppers are said in -- MODEL.html places the marks.
suite('viewerLeftIsLow', 'the drafter facing the piece from the room has its left end on their left', R => {
  const P = (a, c) => ({ x: a * 10, y: c * 10 });
  expect('front below the back on screen: left is the low end', R.viewerLeftIsLow(P, 0, 4, 0, 2), true);
  expect('front above the back: left is the high end', R.viewerLeftIsLow(P, 0, 4, 2, 0), false);
});
suite('sinkBowlSpans', 'a single centred, a double marked in the left bowl, a 60/40 in its bigger right bowl', R => {
  const one = R.sinkBowlSpans(0, 3, 'single', true);
  expect('a single is one bowl, marked', [one.spans.length, one.mark].join(), '1,0');
  expect('centred', ((one.spans[0][0] + one.spans[0][1]) / 2).toFixed(3), '1.500');
  expect('a double marked in its low bowl when the low end is the left', R.sinkBowlSpans(0, 4, 'double', true).mark, 0);
  expect('and its high bowl when the high end is', R.sinkBowlSpans(0, 4, 'double', false).mark, 1);
  const w = ([a, b]) => b - a;
  [true, false].forEach(left => {
    const r = R.sinkBowlSpans(0, 4, 'right', left);
    const big = r.spans[r.mark], small = r.spans[1 - r.mark];
    expect(`60/40 (left ${left ? 'low' : 'high'}): marked in the bigger bowl`, w(big) > w(small), true);
    expect(`60/40 (left ${left ? 'low' : 'high'}): the bigger one is on the right`,
      left ? big[0] > small[0] : big[0] < small[0], true);
  });
  const drop = R.sinkBowlSpans(0, 2.5, 'double', true, 0.15);
  expect('a drop-in sink fills itself to its inset', [drop.spans[0][0], drop.spans[1][1]].map(v => v.toFixed(2)).join(), '0.15,2.35');
});
// THE SIZE MARKS, one placement for MODEL and the CONSTRUCTION LAYOUT sheet
// (jb, 3-4 Dec 2026): tubs depth X width, vanities and the appliances their
// width, toilets nothing.
const markedBy = (R, fixtures, opts = {}) => {
  const said = [];
  R.drawFixtureSizeMarks2D(recordingCtx(), toS, {
    fixtures,
    fixtureGeometry: fx => fixtureGeo(fx.kind === 'tub' ? { tub: true } : {}),
    onMark: m => said.push(`${m.fixture.kind}:${m.label}`),
    ...opts,
  });
  return said;
};
suite('drawFixtureSizeMarks2D', 'a tub says 30X60, a vanity and the appliances their width, a toilet nothing', R => {
  const pieces = ['tub', 'vanity', 'washer', 'dryer', 'dish', 'fridge30', 'toilet'].map(kind => ({ kind, depth: 2.5 }));
  const said = markedBy(R, pieces);
  expect('the tub', said.includes('tub:30X60'), true);
  expect('the vanity, its width only', said.includes('vanity:48'), true);
  ['washer', 'dryer', 'dish', 'fridge30'].forEach(kind =>
    expect(`the ${kind}, its width only`, said.includes(`${kind}:48`), true));
  expect('the toilet says nothing', said.some(m => m.startsWith('toilet')), false);
  expect('FIXTURE SIZES off says none of them', markedBy(R, pieces, { showFixtures: false }).length, 0);
});
suite('isWidthOnlyMarked', 'the vanity and the appliances say one number, a tub two', R => {
  ['vanity', 'vanitydrawers', 'washer', 'dryer', 'dish', 'fridge', 'fridge30'].forEach(kind =>
    expect(`${kind} is width only`, R.isWidthOnlyMarked(kind), true));
  expect('a tub is not', R.isWidthOnlyMarked('tub'), false);
});
suite('sinkBowlsOf', 'a sink says its bowls, or reads them off its size', R => {
  expect('a small drop-in is one bowl', R.sinkBowlsOf({ kind: 'sink', width: 2 }), 'single');
  expect('a wide one two', R.sinkBowlsOf({ kind: 'sink', width: 2.5 }), 'double');
  expect('a sink base is two', R.sinkBowlsOf({ kind: 'sinkbase', width: 4 }), 'double');
  expect('what it says wins', R.sinkBowlsOf({ kind: 'sinkbase', width: 4, bowls: 'right' }), 'right');
});
suite('sinkRimFtOf', 'a SINK CABINET\'s set SINK SIZE, in feet; AUTO (no key) is none', R => {
  expect('AUTO says nothing', R.sinkRimFtOf({ kind: 'sinkbase', width: 4 }), undefined);
  expect('SMALL 18" in a 48" cabinet', R.sinkRimFtOf({ kind: 'sinkbase', width: 4, sinkSize: 18 }), 1.5);
  expect('only a sink cabinet has one', R.sinkRimFtOf({ kind: 'sink', width: 4, sinkSize: 18 }), undefined);
  const rim = R.sinkBowlSpans(0, 4, 'double', true, undefined, 1.5).rim;
  expect('and the rim holds that size', Math.round((rim[1] - rim[0]) * 12), 18);
  const auto = R.sinkBowlSpans(0, 2, 'double', true).rim;
  expect('AUTO in a 24" cabinet is the 18" small double', Math.round((auto[1] - auto[0]) * 12), 18);
});
suite('upperFrontOff2D', 'the uppers\' front line is 12" off the back, toward the room', R => {
  expect('a 24" base: 12" out', R.upperFrontOff2D({ backOff: 0.25, frontOff: 2.25 }), 1.25);
  expect('the other side of its wall too', R.upperFrontOff2D({ backOff: -0.25, frontOff: -2.25 }), -1.25);
  expect('a shallower piece: its own front', R.upperFrontOff2D({ backOff: 0, frontOff: 0.5 }), 0.5);
  // Movie, 24 Oct: "the fridge upper cabinet should be 18" deep".
  expect('over a fridge: 18" out', R.upperFrontOff2D({ backOff: 0.25, frontOff: 2.75 }, { kind: 'fridge' }), 1.75);
  expect('over a 30" fridge too', R.upperFrontOff2D({ backOff: 0.25, frontOff: 2.25 }, { kind: 'fridge30' }), 1.75);
});
const runEnv = (fixtures, uppers = () => true) => ({
  fixtureGeometry: f => ({ frame: meldFrame, alongStart: f.offset - f.width / 2, alongEnd: f.offset + f.width / 2, backOff: 0.25, frontOff: 2.25 }),
  hasUppers: uppers, fixtures,
});
const RUN = [{ id: 'cab', kind: 'cabinet', wallId: 'w', side: 1, offset: 4, width: 8 },
  { id: 'st', kind: 'stove', wallId: 'w', side: 1, offset: 4, width: 2 },
  { id: 'sk', kind: 'sinkbase', wallId: 'w', side: 1, offset: 1, width: 2 },
  { id: 'far', kind: 'stove', wallId: 'other', side: 1, offset: 6, width: 2 }];
const spanText = spans => spans.map(([a, b]) => `${a.toFixed(1)}-${b.toFixed(1)}`).join(' ');
suite('upperSpans2D', 'a run\'s uppers are cut round each piece standing in it, which says its own or none', R => {
  expect('the cabinet run, less the sink base and the stove', spanText(R.upperSpans2D(RUN[0], RUN, runEnv(RUN))), '2.0-3.0 5.0-8.0');
  expect('the stove keeps its own', spanText(R.upperSpans2D(RUN[1], RUN, runEnv(RUN))), '3.0-5.0');
  expect('a piece with no uppers has none to say', R.upperSpans2D(RUN[0], RUN, runEnv(RUN, () => false)).length, 0);
  // Every piece hangs its own now (Movie, 24 Oct: "All lowers, all ON").
  expect('the sink base says its own', spanText(R.upperSpans2D(RUN[2], RUN, runEnv(RUN))), '0.0-2.0');
  // Switched off, it says none -- and the run's are still cut round it.
  const off = f => f.id !== 'sk';
  expect('switched off, the sink base has none', R.upperSpans2D(RUN[2], RUN, runEnv(RUN, off)).length, 0);
  expect('nor does the run hang any over it', spanText(R.upperSpans2D(RUN[0], RUN, runEnv(RUN, off))), '2.0-3.0 5.0-8.0');
});
suite('counterSpans2D', 'a cabinet run under the counter is said either side of a stove standing in it', R => {
  expect('two runs either side', spanText(R.counterSpans2D(RUN[0], RUN, runEnv(RUN))), '0.0-3.0 5.0-8.0');
  expect('a stove on another wall cuts nothing', spanText(R.counterSpans2D(RUN[0], [RUN[0], RUN[3]], runEnv(RUN))), '0.0-8.0');
});

suite('drawCounters2D', 'touching base pieces are one counter, nothing on the wall', R => {
  const all = [{ ...piece('a', 2), levelId: 3 }, { ...piece('b', 4), levelId: 3 }];
  const ctx = recordingCtx();
  R.drawCounters2D(ctx, p => ({ x: p.x, y: p.z }), all, meldEnv(all));
  const m = calls(ctx, 'moveTo'), l = calls(ctx, 'lineTo');
  const segs = m.map((a, i) => [a, l[i]]);
  expect('a counter was drawn', segs.length > 0, true);
  expect('no line across it at the joint',
    segs.some(([a, b]) => Math.abs(a[0] - 3) < 1e-6 && Math.abs(b[0] - 3) < 1e-6), false);
  expect('nothing on the wall face',
    segs.some(([a, b]) => Math.abs(a[1] - 0.25) < 1e-6 && Math.abs(b[1] - 0.25) < 1e-6), false);
  expect('the front at the overhang, all the way along',
    segs.filter(([a, b]) => Math.abs(a[1] - (2.25 + 1 / 12)) < 1e-6 && Math.abs(b[1] - a[1]) < 1e-6)
      .reduce((s, [a, b]) => s + Math.abs(b[0] - a[0]), 0).toFixed(3), '4.000');
});

// THE COUNTER'S CORNERS a dimension snaps to (jb, 8 Dec 2026: "can you make
// the corners of the cabinets (and peninsula ... so i can snap a dimension
// to it"): where the melded outline turns or meets the wall, not the joint.
const cornerText = list => list.map(c => `${c.x.toFixed(2)},${c.z.toFixed(2)}`).sort().join(' ');
suite('counterCorners2D', 'the melded counter\'s corners, each with its piece; none at the joint in line', R => {
  const all = [{ ...piece('a', 2), levelId: 3 }, { ...piece('b', 4), levelId: 3 }];
  const got = R.counterCorners2D(all, meldEnv(all));
  expect('the two front corners and the two at the wall', cornerText(got), '1.00,0.25 1.00,2.33 5.00,0.25 5.00,2.33');
  expect('each is a corner of a piece\'s own top', got.every(c => c.fixture && Number.isInteger(c.index)), true);
  expect('the left ones are the left piece\'s', got.filter(c => c.x < 2).every(c => c.fixture.id === 'a'), true);
  expect('a stove has no top to give corners', R.counterCorners2D([{ ...piece('s', 2), kind: 'stove', levelId: 3 }],
    meldEnv([])).length, 0);
});
suite('counterCornersOf2D', 'one piece\'s own top, corner by corner, in ring order', R => {
  const all = [{ ...piece('a', 2), levelId: 3 }, { ...piece('b', 4), levelId: 3 }];
  const own = R.counterCornersOf2D(all[0], all, meldEnv(all));
  expect('four corners, its own span', cornerText(own), '1.00,0.25 1.00,2.33 3.00,0.25 3.00,2.33');
  expect('a stove standing over part of it cuts its top back', cornerText(R.counterCornersOf2D({ ...piece('c', 4), levelId: 3 },
    [{ ...piece('st', 3.5), kind: 'stove', levelId: 3 }], meldEnv([]))), '4.50,0.25 4.50,2.33 5.00,0.25 5.00,2.33');
});

// PONY WALL (jb, 2 Dec 2026): "a more gray line slightly grey and maybe
// thinner", changing colour where its top passes the floor line.
suite('drawPonyWall2D', 'a thin grey outline, blue past the floor line', R => {
  const ctx = recordingCtx();
  const wall = { start: { x: 0, z: 0 }, end: { x: 4, z: 0 } };
  R.drawPonyWall2D(ctx, p => ({ x: p.x, y: p.z }), wall,
    { pieces: [{ t0: 0, t1: 2, blue: false }, { t0: 2, t1: 4, blue: true }], thicknessFt: 0.5 });
  expect('one outline per piece', count(ctx, 'stroke'), 2);
  expect('grey, then blue', JSON.stringify(sets(ctx, 'strokeStyle').map(String)), '["#8c8f93","#2f7fd8"]');
  expect('a thin line', sets(ctx, 'lineWidth').map(Number).every(w => w <= 1), true);
  expect('no paper, no fill', count(ctx, 'fill'), 0);
});

suite('drawFixture2D', 'a full height cab is a plain box saying FULL HT., no cross', R => {
  // jb, 2 Dec 2026: "should look like the lower cabinet but without the
  // upper dotted line and then above the width also add centred text FULL
  // HT." -- and "no x".
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, { kind: 'tallcab' }, {}, null, fixtureEnv());
  const ops = ctx.tape.filter(e => e.op === 'moveTo' || e.op === 'lineTo')
    .map(e => `${e.op}:${Math.round(e.args[0])},${Math.round(e.args[1])}`);
  const diag = (a, b) => ops.some((o, i) => o === `moveTo:${a}` && ops[i + 1] === `lineTo:${b}`);
  expect('no diagonal', diag('400,300', '440,320'), false);
  expect('nor the other', diag('440,300', '400,320'), false);
  expect('it says FULL HT.', calls(ctx, 'fillText').some(a => a[0] === 'FULL HT.'), true);
});

// jb, 2 Dec 2026: "can we show dotted lines where the seperation of cabinets
// under countertop (not solid)". A run along one wall: pieces 0-3, 3-4 and
// 4-7 ft, toS putting along 0 at x 400, 10 px a foot. The joints at x 430
// and 440 are dotted; the free ends at 400 and 470 are not.
const underTopRun = (kinds, over = {}) => {
  const spans = [[0, 3], [3, 4], [4, 7]];
  const fixtures = kinds.map((kind, i) => ({ kind, levelId: 1, i }));
  const geoOf = fx => fixtureGeo({ alongStart: spans[fx.i][0], alongEnd: spans[fx.i][1] });
  return { fixtures, env: fixtureEnv({ fixtures, fixtureGeometry: geoOf, ...over }) };
};
// The x of every vertical line drawn while a dash is set, and while none is.
const endLines = ctx => {
  const dotted = new Set(), solid = new Set();
  // Only what is stroked: a path filled and not stroked draws no line.
  let dash = false, from = null, path = [];
  ctx.tape.forEach(e => {
    if (e.op === 'setLineDash') dash = !!(e.args[0] && e.args[0].length);
    else if (e.op === 'restore') dash = false;
    else if (e.op === 'beginPath') path = [];
    else if (e.op === 'moveTo') from = e.args;
    else if (e.op === 'lineTo' && from) {
      if (Math.abs(e.args[0] - from[0]) < 0.01 && Math.abs(e.args[1] - from[1]) > 1) path.push(Math.round(from[0]));
      from = e.args;
    } else if (e.op === 'stroke') path.forEach(x => (dash ? dotted : solid).add(x));
  });
  return { dotted: [...dotted].sort(), solid: [...solid].sort() };
};
suite('drawFixture2D', 'vanities side by side: the joints under their top dotted, the free ends solid', R => {
  const { fixtures, env } = underTopRun(['vanity', 'vanitydrawers', 'vanity']);
  const lines = fixtures.map(fx => { const ctx = recordingCtx(); R.drawFixture2D(ctx, toS, fx, {}, null, env); return endLines(ctx); });
  expect('the left vanity: its joint dotted', JSON.stringify(lines[0].dotted), '[430]');
  expect('its free end solid', lines[0].solid.includes(400), true);
  expect('the drawers: both ends dotted', JSON.stringify(lines[1].dotted), '[430,440]');
  expect('and neither solid', lines[1].solid.some(x => x === 430 || x === 440), false);
  expect('the right vanity: its joint dotted, its free end solid',
    JSON.stringify([lines[2].dotted, lines[2].solid.includes(470)]), '[[440],true]');
  const alone = recordingCtx();
  R.drawFixture2D(alone, toS, { kind: 'vanity' }, {}, null, fixtureEnv());
  expect('a vanity on its own dots nothing', endLines(alone).dotted.length, 0);
});
suite('drawFixture2D', 'a melded kitchen run dots its joints, not its end at the stove', R => {
  const { fixtures, env } = underTopRun(['cabinet', 'dish', 'stove'], { meldCounters: true });
  const draw = fx => { const ctx = recordingCtx(); R.drawFixture2D(ctx, toS, fx, {}, null, env); return endLines(ctx); };
  const cab = draw(fixtures[0]), dw = draw(fixtures[1]);
  expect('the cabinet: its joint to the DW dotted', JSON.stringify(cab.dotted), '[430]');
  expect('its free end not', cab.solid.includes(400), true);
  expect('the DW: the joint to the cabinet dotted, the end at the stove not',
    JSON.stringify([dw.dotted.includes(430), dw.solid.includes(440)]), '[true,true]');
});

suite('drawFixture2D', 'a melded full height cab fronts in line with the counter', R => {
  // "same size so it lines up with the lower cabinet" (jb, 2 Dec 2026): its
  // outline runs from the wall face to the counter's front, the overhang
  // past its own box.
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, { kind: 'tallcab' }, {}, null,
    fixtureEnv({ meldCounters: true }, { faceOff: 0 }));
  const ys = calls(ctx, 'lineTo').map(a => Math.round(a[1] * 10) / 10);
  // toS: y = 300 + 10 * across; the box front is 2 ft, the overhang 0.1 ft.
  expect('the front at the counter line', ys.includes(321), true);
});

suite('drawFixture2D', 'a preview is drawn faint', R => {
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, { kind: 'sink' }, { preview: true }, null, fixtureEnv());
  expect('faint', sets(ctx, 'globalAlpha')[0], 0.55);
  const solid = recordingCtx();
  R.drawFixture2D(solid, toS, { kind: 'sink' }, {}, null, fixtureEnv());
  expect('and a committed one is not', sets(solid, 'globalAlpha')[0], 1);
});

suite('drawFixture2D', 'the fixture wears the colour the page handed it', R => {
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, { kind: 'cabinet' }, {}, null, fixtureEnv({ FIXTURE_COLOR: '#123456' }));
  expect('stroked in it', sets(ctx, 'strokeStyle').includes('#123456'), true);
});

// The body fill was a literal white until the night page needed it not to be.
// Checked SEPARATELY from FIXTURE_COLOR above, and not folded into it: they are
// two different colours off two different palette keys -- linework and ground --
// and one check reading both would pass while either was wired to the other.
suite('drawFixture2D', 'and the body is filled with the ground the page handed it', R => {
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, { kind: 'cabinet' }, {}, null, fixtureEnv({ fixtureFill: '#abcdef' }));
  expect('filled in it', sets(ctx, 'fillStyle').includes('#abcdef'), true);
  // The discriminator: a fill that is still the old literal would also pass a
  // bare "something was filled" assertion.
  expect('and not in the white it used to be',
    sets(ctx, 'fillStyle').includes('rgba(255,255,255,0.65)'), false);
});

suite('drawFixture2D', 'a countertop edge runs past the cabinet face, on the front side', R => {
  const frontEdge = frontOff => {
    const ctx = recordingCtx();
    R.drawFixture2D(ctx, toS, { kind: 'cabinet' }, {}, null,
      fixtureEnv({ COUNTER_OVERHANG_FT: 0.5 }, { backOff: 0, frontOff }));
    // The counter line is the first stroked pair after the carcass rect.
    return calls(ctx, 'lineTo').map(a => a[1]);
  };
  expect('a front at +2ft puts the counter beyond it', frontEdge(2).includes(300 + 25), true);
  expect('a fixture facing the other way overhangs the other way',
    frontEdge(-2).includes(300 - 25), true);
});

suite('drawFixture2D', 'a closet door leaves a gap with a jamb line each side', R => {
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, { kind: 'closet' }, {}, null,
    fixtureEnv({ closetDoorFor: () => ({ widthFt: 2 }) }, { alongStart: 0, alongEnd: 4 }));
  const withDoor = count(ctx, 'stroke');
  const solid = recordingCtx();
  R.drawFixture2D(solid, toS, { kind: 'closet' }, {}, null,
    fixtureEnv({ closetDoorFor: () => null }, { alongStart: 0, alongEnd: 4 }));
  expect('a doorless closet strokes fewer times', count(solid, 'stroke') < withDoor, true);
});

suite('drawFixture2D', 'the door follows the closet width, not the space between its side walls', R => {
  // Movie's ruling: a run snugged into a crossing wall skips a side wall and
  // widens the inside, and still gets the same door.
  let askedWith = null;
  R.drawFixture2D(recordingCtx(), toS, { kind: 'closet' }, {}, null,
    fixtureEnv({ closetDoorFor: w => { askedWith = w; return { widthFt: 2 }; } },
      { alongStart: 0, alongEnd: 4 }));
  expect('asked about the full 4ft run', askedWith, 4);
});

suite('drawFixture2D', 'a side wall is skipped where the run snugs into a crossing wall', R => {
  const hostWall = { levelId: 'L1', view: 'plan' };
  const strokesWhenCrossing = crossing => {
    const ctx = recordingCtx();
    R.drawFixture2D(ctx, toS, { kind: 'closet' }, {}, null, fixtureEnv({
      walls: [hostWall, { levelId: 'L1', view: 'plan' }],
      wallCross: () => (crossing ? { s: 0.5, along: 0 } : null),
    }, { wall: hostWall, alongStart: 0, alongEnd: 4 }));
    return count(ctx, 'stroke');
  };
  expect('snugged, one side wall fewer is drawn', strokesWhenCrossing(true) < strokesWhenCrossing(false), true);
});

suite('drawFixture2D', 'a tub is drawn over its own run, not the fixture run', R => {
  const ctx = recordingCtx();
  R.drawFixture2D(ctx, toS, { kind: 'tub' }, {}, null, fixtureEnv({}, {
    tub: true, alongStart: 0, alongEnd: 4, tubAlongStart: 1, tubAlongEnd: 6,
  }));
  const xs = calls(ctx, 'moveTo').map(a => a[0]).concat(calls(ctx, 'lineTo').map(a => a[0]));
  expect('it reaches the tub end at 6ft', Math.max(...xs), 460);
  expect('and starts at the tub start, not zero', Math.min(...xs), 410);
});

// ── drawFloor2D: three modes, holes, and the garage note ──
const RECT = [{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 14 }, { x: 0, z: 14 }];
const floorColors = {
  fill: 'rgba(90,90,90,0.2)', fillPreview: 'rgba(90,90,90,0.1)',
  stroke: '#345', strokePreview: '#9ab', selected: '#f60',
};
const floorEnv = over => ({
  colors: floorColors,
  surfaceOpeningsFor: () => [],
  offsetOutline: (pts, by) => pts.map(p => ({ x: p.x - by, z: p.z - by })),
  formatInchesOnly: inches => `${inches}"`,
  garageEdgeDepthIn: 12, garageEdgeTaperRunIn: 12, garageSlabThicknessIn: 4,
  ...over,
});

suite('drawFloor2D', 'a floor of one point is not a floor', R => {
  const ctx = recordingCtx();
  R.drawFloor2D(ctx, toS, { points: [{ x: 0, z: 0 }] }, {}, floorEnv());
  expect('nothing painted', ctx.tape.length, 0);
});

suite('drawFloor2D', 'a committed slab fills, strokes and grows corner handles', R => {
  const ctx = recordingCtx();
  R.drawFloor2D(ctx, toS, { points: RECT }, {}, floorEnv());
  expect('filled even-odd', calls(ctx, 'fill')[0][0], 'evenodd');
  expect('in the page fill colour', sets(ctx, 'fillStyle').includes(floorColors.fill), true);
  expect('one handle per corner', count(ctx, 'fillRect'), 4);
});

suite('drawFloor2D', 'a deck takes no wash: a light diagonal hatch, or nothing (jb, 11 Dec 2026)', R => {
  const house = recordingCtx();
  R.drawFloor2D(house, toS, { points: RECT }, {}, floorEnv({ isDeck: () => false }));
  expect('the house floor keeps its wash', sets(house, 'fillStyle').includes(floorColors.fill), true);
  const deck = recordingCtx();
  R.drawFloor2D(deck, toS, { points: RECT }, {}, floorEnv({ isDeck: () => true }));
  expect('a deck has no wash', count(deck, 'fill'), 0);
  expect('it is clipped to the deck and hatched', count(deck, 'clip') >= 1 && count(deck, 'lineTo') > 20, true);
  expect('faintly', sets(deck, 'globalAlpha').some(a => a < 0.5), true);
  const bare = recordingCtx();
  R.drawFloor2D(bare, toS, { points: RECT }, {}, floorEnv({ isDeck: () => true, deckLook: 'none' }));
  expect('NONE: no wash and no hatch', count(bare, 'fill') + count(bare, 'clip'), 0);
  expect('still outlined', count(bare, 'stroke'), 1);
});

suite('deckHatch2D', 'one deck hatch for the plan and the section band (jb, 12 Dec 2026)', R => {
  const ctx = recordingCtx();
  R.deckHatch2D(ctx, { minX: 0, maxX: 200, minY: 0, maxY: 20 }, 20, '#123456');
  expect('clipped even-odd to the caller\'s path', calls(ctx, 'clip')[0][0], 'evenodd');
  expect('in the colour given', sets(ctx, 'strokeStyle').includes('#123456'), true);
  expect('faintly', sets(ctx, 'globalAlpha').some(a => a < 0.5), true);
  expect('1 ft apart across 10 ft and a bit', count(ctx, 'lineTo') >= 10 && count(ctx, 'lineTo') <= 13, true);
  const tight = recordingCtx();
  R.deckHatch2D(tight, { minX: 0, maxX: 200, minY: 0, maxY: 20 }, 2, '#000');
  expect('doubled until 5 px apart when zoomed out', count(tight, 'lineTo') <= 50, true);
  const none = recordingCtx();
  R.deckHatch2D(none, { minX: 0, maxX: 200, minY: 0, maxY: 20 }, 0, '#000');
  expect('no scale, nothing drawn', none.tape.length, 0);
});

suite('drawFloor2D', 'a preview is dashed and grows no handles', R => {
  const ctx = recordingCtx();
  R.drawFloor2D(ctx, toS, { points: RECT }, { preview: true }, floorEnv());
  expect('dashed', JSON.stringify(calls(ctx, 'setLineDash')[0][0]), '[6,4]');
  expect('no handles', count(ctx, 'fillRect'), 0);
  expect('and the preview fill', sets(ctx, 'fillStyle').includes(floorColors.fillPreview), true);
});

suite('drawFloor2D', 'a selected slab is drawn heavier, in the selected colour', R => {
  const plain = recordingCtx();
  R.drawFloor2D(plain, toS, { points: RECT }, {}, floorEnv());
  const picked = recordingCtx();
  R.drawFloor2D(picked, toS, { points: RECT }, { selected: true }, floorEnv());
  expect('heavier', Math.max(...sets(picked, 'lineWidth')) > Math.max(...sets(plain, 'lineWidth')), true);
  expect('and in the selected colour', sets(picked, 'strokeStyle').includes(floorColors.selected), true);
});

suite('drawFloor2D', 'a reference floor is dashed, faint, and stops before the handles', R => {
  const ctx = recordingCtx();
  R.drawFloor2D(ctx, toS, { points: RECT, garage: true, id: 'f1' }, { referenceColor: 'rgba(1,2,3,0.5)' }, floorEnv());
  expect('no handles', count(ctx, 'fillRect'), 0);
  expect('faded to 0.08', sets(ctx, 'fillStyle').includes('rgba(1,2,3,0.08)'), true);
  expect('and no garage note, because it returns first', count(ctx, 'fillText'), 0);
});

suite('drawFloor2D', 'an opening is a hole in the fill, not a shape on top of it', R => {
  const hole = [{ x: 5, z: 5 }, { x: 9, z: 5 }, { x: 9, z: 9 }, { x: 5, z: 9 }];
  const ctx = recordingCtx();
  R.drawFloor2D(ctx, toS, { points: RECT, id: 'f1' }, {},
    floorEnv({ surfaceOpeningsFor: () => [{ points: hole }] }));
  expect('one fill for both rings', count(ctx, 'fill'), 1);
  expect('even-odd, so the hole reads as a hole', calls(ctx, 'fill')[0][0], 'evenodd');
  expect('two closed rings', count(ctx, 'closePath'), 2);
  expect('handles on the slab and on the hole', count(ctx, 'fillRect'), 8);
});

suite('drawFloor2D', 'a floor with no id is never asked for openings', R => {
  let asked = 0;
  R.drawFloor2D(recordingCtx(), toS, { points: RECT }, {},
    floorEnv({ surfaceOpeningsFor: () => { asked += 1; return []; } }));
  expect('not asked', asked, 0);
});

suite('drawFloor2D', 'a garage slab carries its pour note; a plain floor carries none', R => {
  const plain = recordingCtx();
  R.drawFloor2D(plain, toS, { points: RECT }, {}, floorEnv());
  expect('no note on a plain floor', count(plain, 'fillText'), 0);
  const garage = recordingCtx();
  R.drawFloor2D(garage, toS, { points: RECT, garage: true }, {}, floorEnv());
  expect('a garage says so', calls(garage, 'fillText')[0][0], '4" GARAGE SLAB');
});

suite('drawFloor2D', 'a sloped garage slab names the slope and where it falls to', R => {
  const ctx = recordingCtx();
  R.drawFloor2D(ctx, toS, { points: RECT, garage: true, slopeInPerFt: 1 / 8 }, {}, floorEnv());
  expect('the eighth is written as a fraction', calls(ctx, 'fillText')[0][0],
    '4" GARAGE SLAB — SLOPE 1/8"/FT TO DOOR');
});

suite('drawFloor2D', 'a thickened-edge slab reads level, and shows its taper ring', R => {
  const ctx = recordingCtx();
  R.drawFloor2D(ctx, toS, { points: RECT, garage: true, thickenedEdge: true }, {}, floorEnv());
  expect('the note says level, not sloped', calls(ctx, 'fillText')[0][0],
    '4" THICKENED-EDGE SLAB — LEVEL, 1\'-0" EDGE, 45° TAPER');
  expect('and a dashed ring is drawn inside it',
    calls(ctx, 'setLineDash').some(a => JSON.stringify(a[0]) === '[4,4]'), true);
});

// ── drawRoof2D ──
const roofEnv = over => ({
  isPrinting: false,
  surfaceOpeningsFor: () => [],
  offsetOutline: (pts, by) => pts.map(p => ({ x: p.x - by, z: p.z - by })),
  roofSkeleton: () => [],
  ...over,
});
const ROOF = { id: 'r1', points: RECT, edges: ['eave', 'eave', 'eave', 'eave'], overhang: 1 };

// Movie, 5 Oct: on the ROOF PLAN the main roof stops at the outside face of
// the 2nd floor walls -- the caller hands that outline as `exclude`, and the
// sheet is clipped away inside it.
suite('drawRoof2D', 'an excluded outline clips the roof away inside it', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, { exclude: [[{ x: 1, z: 1 }, { x: 2, z: 1 }, { x: 2, z: 2 }]] }, roofEnv());
  expect('clipped even-odd', calls(ctx, 'clip').map(a => a[0]).join(','), 'evenodd');
  const plain = recordingCtx();
  R.drawRoof2D(plain, toS, ROOF, {}, roofEnv());
  expect('and no clip without one', count(plain, 'clip'), 0);
});

// ── drawWallTops2D ──
// Movie, 5 Oct: "show the tops of the walls that the roofs are sitting on
// (should be 5.5\" walls on both levels)", thin and solid.
suite('drawWallTops2D', 'each wall draws both faces, a wall thickness apart', R => {
  const ctx = recordingCtx();
  const wall = { start: { x: 0, z: 0 }, end: { x: 10, z: 0 } };
  R.drawWallTops2D(ctx, toS, [wall], { thicknessFt: () => 5.5 / 12, color: '#123' },
    { wallFaceOffsets: (w, t) => ({ startOff: 0, endOff: t }) });
  const ys = calls(ctx, 'moveTo').map(a => a[1]);
  expect('two faces', ys.length, 2);
  expect('5 1/2" apart', Math.round((Math.max(...ys) - Math.min(...ys)) * 1000) / 1000,
    Math.round(5.5 / 12 * 10 * 1000) / 1000);
  expect('solid, thin, in the caller\'s ink', JSON.stringify([calls(ctx, 'setLineDash')[0][0].length,
    sets(ctx, 'lineWidth').includes(1), sets(ctx, 'strokeStyle').includes('#123')]), '[0,true,true]');
});
suite('drawWallTops2D', 'no walls, nothing drawn', R => {
  const ctx = recordingCtx();
  R.drawWallTops2D(ctx, toS, [], {}, {});
  expect('nothing painted', ctx.tape.length, 0);
});

// Movie, 16 Oct: "show it as dotted line (under the upper roof overhang) make
// it clear they are 2 different roofs that way". The env answers which
// stretches of which edges lie under a higher roof (geometry-2d
// roofHiddenSpans); the painter leaves them out of the solid outline and
// goes over them dotted.
suite('drawRoof2D', 'what runs under a higher roof is left out of the solid line and dotted', R => {
  const ctx = recordingCtx();
  // the first half of edge 1, (20,0)->(20,14), lies under another roof
  R.drawRoof2D(ctx, toS, ROOF, {}, roofEnv({ roofHidden: () => [[], [[0, 0.5]], [], []] }));
  const tape = ctx.tape;
  const dotted = tape.findIndex(e => e.op === 'setLineDash' && JSON.stringify(e.args[0]) === '[3,3]');
  expect('a dotted pass is made', dotted >= 0, true);
  const after = tape.slice(dotted);
  const stop = after.findIndex(e => e.op === 'stroke');
  const dots = after.slice(0, stop).filter(e => e.op === 'moveTo' || e.op === 'lineTo').map(e => e.args.join(','));
  expect('and it runs from the corner to the middle of the edge', dots.join(' '), '600,300 600,370');
  // the solid outline picks up again where the hidden stretch ends
  const solid = tape.slice(0, dotted).filter(e => e.op === 'moveTo').map(e => e.args.join(','));
  expect('the solid line starts again past it', solid.includes('600,370'), true);
  const plain = recordingCtx();
  R.drawRoof2D(plain, toS, ROOF, {}, roofEnv({ roofHidden: () => [[], [], [], []] }));
  expect('nothing under: no dotted pass', calls(plain, 'setLineDash').some(a => JSON.stringify(a[0]) === '[3,3]'), false);
});

suite('drawRoof2D', 'a roof needs three points', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, { ...ROOF, points: RECT.slice(0, 2) }, {}, roofEnv());
  expect('nothing painted', ctx.tape.length, 0);
});

suite('drawRoof2D', 'a committed roof fills even-odd and dots its vertices', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, {}, roofEnv());
  expect('filled even-odd', calls(ctx, 'fill')[0][0], 'evenodd');
  expect('a dot per corner', count(ctx, 'arc'), 4);
});

suite('drawRoof2D', 'a reference roof is not filled and grows no dots', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, { referenceColor: '#888' }, roofEnv());
  expect('no fill', count(ctx, 'fill'), 0);
  expect('no vertex dots', count(ctx, 'arc'), 0);
  expect('drawn in the reference colour', sets(ctx, 'strokeStyle').includes('#888'), true);
});

suite('drawRoof2D', 'printing keeps the roof but drops the vertex dots', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, {}, roofEnv({ isPrinting: true }));
  expect('no dots', count(ctx, 'arc'), 0);
  expect('the roof is still stroked', count(ctx, 'stroke') >= 1, true);
});

suite('drawRoof2D', 'a gable edge reads as a double line; an eave does not', R => {
  const strokesFor = edges => {
    const ctx = recordingCtx();
    R.drawRoof2D(ctx, toS, { ...ROOF, edges }, {}, roofEnv());
    return count(ctx, 'stroke');
  };
  const allEaves = strokesFor(['eave', 'eave', 'eave', 'eave']);
  expect('one gable adds its wall line', strokesFor(['gable', 'eave', 'eave', 'eave']), allEaves + 1);
  expect('two gables add two', strokesFor(['gable', 'eave', 'gable', 'eave']), allEaves + 2);
});

suite('drawRoof2D', 'with no overhang there is no second line to draw', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, { ...ROOF, edges: ['gable', 'eave', 'eave', 'eave'], overhang: 0 }, {}, roofEnv());
  const eaves = recordingCtx();
  R.drawRoof2D(eaves, toS, { ...ROOF, edges: ['eave', 'eave', 'eave', 'eave'], overhang: 0 }, {}, roofEnv());
  expect('a gable with no overhang draws no wall ring', count(ctx, 'stroke'), count(eaves, 'stroke'));
});

suite('drawRoof2D', 'tagging labels every edge by what it is', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, { ...ROOF, edges: ['gable', 'eave', 'gable', 'eave'] },
    { tagging: true }, roofEnv());
  expect('four labels', count(ctx, 'fillText'), 4);
  expect('naming each edge', calls(ctx, 'fillText').map(a => a[0]).join(','), 'GABLE,EAVE,GABLE,EAVE');
});

suite('drawRoof2D', 'a tagged reference roof is not labelled -- it is not the one being edited', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, { tagging: true, referenceColor: '#888' }, roofEnv());
  expect('no labels', count(ctx, 'fillText'), 0);
});

suite('drawRoof2D', 'ridge, hip and valley guides are drawn dashed, from the skeleton', R => {
  const skeleton = [
    { a: { x: 0, z: 7 }, b: { x: 20, z: 7 } },
    { a: { x: 0, z: 0 }, b: { x: 7, z: 7 } },
  ];
  const bare = recordingCtx();
  R.drawRoof2D(bare, toS, ROOF, {}, roofEnv());
  const withGuides = recordingCtx();
  R.drawRoof2D(withGuides, toS, ROOF, {}, roofEnv({ roofSkeleton: () => skeleton }));
  expect('each guide is one more stroke', count(withGuides, 'stroke'), count(bare, 'stroke') + 2);
  expect('drawn dashed', calls(withGuides, 'setLineDash').some(a => JSON.stringify(a[0]) === '[8,5]'), true);
});

// ── AND A ROOF WITH A PIECE CUT OUT OF IT ──
// Movie, 5 Oct: "the main floor roof should stop at the new wall". The cut is
// a hole in the sheet -- in the fill and in the outline, like an opening --
// and a ridge guide stops at it, where the page says.
const ROOF_CUT = { points: [{ x: 6, z: 4 }, { x: 14, z: 4 }, { x: 14, z: 10 }, { x: 6, z: 10 }] };
suite('drawRoof2D', 'a cut is a hole in the sheet, filled round and outlined', R => {
  const bare = recordingCtx();
  R.drawRoof2D(bare, toS, ROOF, {}, roofEnv());
  const cut = recordingCtx();
  R.drawRoof2D(cut, toS, { ...ROOF, cuts: [ROOF_CUT] }, {}, roofEnv());
  expect('one more closed loop in the path', count(cut, 'closePath'), count(bare, 'closePath') + 1);
  expect('still filled even-odd', calls(cut, 'fill')[0][0], 'evenodd');
});
suite('drawRoof2D', 'a ridge guide stops at a cut when the page says where', R => {
  const ridge = [{ a: { x: 0, z: 7 }, b: { x: 20, z: 7 } }];
  const split = seg => [{ a: seg.a, b: { x: 6, z: 7 } }, { a: { x: 14, z: 7 }, b: seg.b }];
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, { ...ROOF, cuts: [ROOF_CUT] }, {},
    roofEnv({ roofSkeleton: () => ridge, cutRoofSegment: split }));
  const bare = recordingCtx();
  R.drawRoof2D(bare, toS, { ...ROOF, cuts: [ROOF_CUT] }, {}, roofEnv());
  expect('the guide is drawn in two pieces, either side', count(ctx, 'stroke'), count(bare, 'stroke') + 2);
});

// THE SKIN REACHES THE ROOF -- and the sentinel is what makes that provable.
//
// SENTINEL_ROOF is not #c4915a. If it were, a painter that hardcoded the new
// night brown would satisfy every assertion below and the checks would prove
// only that somebody typed the same string twice. A colour no palette contains
// can only arrive through env.
const SENTINEL_ROOF = '#00ff88';
const SENTINEL_GUIDE = '#ff00cc';
const skinnedRoofEnv = over => roofEnv({ colors: { roof: SENTINEL_ROOF, roofGuide: SENTINEL_GUIDE }, ...over });

suite('drawRoof2D', 'the outline, the tags and the corner dots all take the skin colour', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, { ...ROOF, edges: ['gable', 'eave', 'eave', 'eave'] },
    { tagging: true }, skinnedRoofEnv());
  expect('the outline is stroked in it', sets(ctx, 'strokeStyle').includes(SENTINEL_ROOF), true);
  expect('the GABLE tag is filled in it', sets(ctx, 'fillStyle').includes(SENTINEL_ROOF), true);
  expect('and the old day brown appears nowhere',
    [...sets(ctx, 'strokeStyle'), ...sets(ctx, 'fillStyle')]
      .some(v => String(v).toLowerCase().includes('7a4a21')), false);
});

suite('drawRoof2D', 'the wash and the EAVE tag are DERIVED from it, not stored beside it', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, { tagging: true }, skinnedRoofEnv());
  const fills = sets(ctx, 'fillStyle').map(String);
  // #00ff88 is rgb(0,255,136). The wash and the tag must be that colour at
  // their own alphas -- not a second brown that happens to sit under it.
  expect('the fill wash is the skin colour at 0.07',
    fills.includes('rgba(0,255,136,0.07)'), true);
  expect('the EAVE tag is the same colour at 0.7',
    fills.includes('rgba(0,255,136,0.7)'), true);
  expect('and nothing is painted in the old decimal spelling',
    fills.some(v => v.includes('122,74,33')), false);
});

suite('drawRoof2D', 'the guides take their own role, not the roof colour', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, {}, skinnedRoofEnv({
    roofSkeleton: () => [{ a: { x: 0, z: 0 }, b: { x: 4, z: 4 } }],
  }));
  const strokes = sets(ctx, 'strokeStyle');
  expect('the guide colour is used', strokes.includes(SENTINEL_GUIDE), true);
  // The control. Without it, a painter that drew the guides in the ROOF
  // colour would still satisfy "the guide colour is used" -- because the
  // outline set it earlier in the same tape.
  expect('and it is a different value from the roof itself',
    SENTINEL_GUIDE !== SENTINEL_ROOF && strokes.includes(SENTINEL_ROOF), true);
});

suite('drawRoof2D', 'a reference colour still overrides the skin entirely', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, { referenceColor: '#888' }, skinnedRoofEnv({
    roofSkeleton: () => [{ a: { x: 0, z: 0 }, b: { x: 4, z: 4 } }],
  }));
  const all = [...sets(ctx, 'strokeStyle'), ...sets(ctx, 'fillStyle')].map(String);
  expect('everything is drawn in the reference colour', all.every(v => v === '#888'), true);
  expect('the skin does not leak through',
    all.some(v => v.includes('00ff88') || v.includes('ff00cc')), false);
});

// ── TWO SHEETS IN ONE PLANE SHOW NO LINE BETWEEN THEM ────────────────────
//
// Movie, 24 Sep, on the roof plan once the tie piece was built: *"your
// updated roof has an extra line in it, that should be all one connected
// roof"*. geometry-2d's `roofWeldSpans` decides WHICH stretches are interior
// to the combined sheet -- proto/geometry-2d-weld-harness.js measures that
// against a real build -- and these ask only what the painter does with the
// answer, which is a different question and the one this file owns.
//
// THE PATH, NOT THE STROKE COUNT. The checks above this point count `stroke`
// calls, which is the right instrument for "is there a second line". It is
// the wrong one here: a weld does not add or remove a stroke, it takes a bite
// out of a path, and a painter that dropped the bite in the wrong place would
// keep the count exactly. So these read moveTo/lineTo.
// ONLY WHAT WAS STROKED. The first cut of this read every moveTo/lineTo on
// the tape, which is the painter's own lesson back again: the FILL path is
// built first and carries the whole closed footprint, so a welded edge still
// appeared in it and the check that the weld was left undrawn passed on a
// path nobody strokes. Segments are grouped by beginPath and a group counts
// only if a `stroke` consumed it.
const strokedSegs = ctx => {
  const groups = [];
  let cur = null, pen = null, first = null;
  ctx.tape.forEach(e => {
    if (e.op === 'beginPath') { cur = { segs: [], stroked: false }; groups.push(cur); pen = null; first = null; return; }
    if (!cur) return;
    if (e.op === 'moveTo') { pen = { x: e.args[0], y: e.args[1] }; first = pen; return; }
    if (e.op === 'lineTo') {
      const to = { x: e.args[0], y: e.args[1] };
      if (pen) cur.segs.push(`${pen.x},${pen.y}->${to.x},${to.y}`);
      pen = to;
      return;
    }
    if (e.op === 'closePath' && pen && first) { cur.segs.push(`${pen.x},${pen.y}->${first.x},${first.y}`); pen = first; return; }
    if (e.op === 'stroke') cur.stroked = true;
  });
  return groups.filter(g => g.stroked).flatMap(g => g.segs);
};
const weldEnv = welds => roofEnv({ roofWelds: () => welds });

suite('drawRoof2D', 'with nothing welded the painter draws exactly what it always drew', R => {
  const bare = recordingCtx();
  R.drawRoof2D(bare, toS, ROOF, {}, roofEnv());
  const empty = recordingCtx();
  R.drawRoof2D(empty, toS, ROOF, {}, weldEnv([[], [], [], []]));
  expect('an all-empty answer changes no call at all',
    JSON.stringify(empty.tape), JSON.stringify(bare.tape));
  const absent = recordingCtx();
  R.drawRoof2D(absent, toS, ROOF, {}, roofEnv({ roofWelds: () => null }));
  expect('and neither does a page that cannot answer',
    JSON.stringify(absent.tape), JSON.stringify(bare.tape));
});

suite('drawRoof2D', 'a welded stretch is the one piece of the outline not drawn', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, {}, weldEnv([[[0.25, 0.75]], [], [], []]));
  const segs = strokedSegs(ctx);
  expect('the near end of edge 0 is drawn', segs.includes('400,300->450,300'), true);
  expect('the far end of edge 0 is drawn', segs.includes('550,300->600,300'), true);
  expect('the welded middle is not', segs.some(s => s === '450,300->550,300'), false);
  expect('and no stroke crosses it',
    segs.some(s => /^4[0-4]\d?,300->5[5-9]\d?,300$/.test(s)), false);
});

suite('drawRoof2D', 'a wholly welded edge leaves the outline open, and the rest closed', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, {}, weldEnv([[[0, 1]], [], [], []]));
  const segs = strokedSegs(ctx);
  expect('nothing runs along the welded edge',
    segs.some(s => s.startsWith('400,300->') && s.endsWith(',300')), false);
  expect('the other three edges still run', ['600,300->600,440',
    '600,440->400,440', '400,440->400,300'].every(s => segs.includes(s)), true);
});

suite('drawRoof2D', 'two edges that survive a weld stay ONE sub-path at their corner', R => {
  // A corner drawn as two sub-paths opens a notch the width of the pen. The
  // painter carries the pen forward when the next span starts where the last
  // one stopped, so a weld on edge 0 must not break the corner at edge 1/2.
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, {}, weldEnv([[[0.25, 0.75]], [], [], []]));
  const after = ctx.tape.map((e, i) => ({ e, i }))
    .filter(({ e }) => e.op === 'moveTo' && e.args[0] === 600 && e.args[1] === 440);
  expect('no pen lift at the corner the weld does not touch', after.length, 0);
});

suite('drawRoof2D', 'the fill is the whole sheet, welded or not', R => {
  const bare = recordingCtx();
  R.drawRoof2D(bare, toS, ROOF, {}, roofEnv());
  const cut = recordingCtx();
  R.drawRoof2D(cut, toS, ROOF, {}, weldEnv([[[0.25, 0.75]], [], [], []]));
  expect('still filled even-odd', calls(cut, 'fill')[0][0], 'evenodd');
  // The fill runs off the path built BEFORE the stroke is rebuilt, so the
  // calls up to and including `fill` have to be untouched -- a weld that ate
  // into the wash would leave a notch in the roof itself.
  const upTo = ctx => JSON.stringify(ctx.tape.slice(0, ctx.tape.findIndex(e => e.op === 'fill') + 1));
  expect('off a path the weld never touched', upTo(cut), upTo(bare));
});

suite('drawRoof2D', 'a background reference is another drawing, and welds to nothing', R => {
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, { referenceColor: '#888' }, weldEnv([[[0, 1]], [], [], []]));
  expect('the ghost keeps its whole outline',
    strokedSegs(ctx).includes('400,300->600,300'), true);
});

suite('drawRoof2D', 'welds arriving overlapped or out of order still draw each piece once', R => {
  const ctx = recordingCtx();
  // The last one runs BACKWARDS, which is the case that used to put the pen
  // behind itself and draw the weld it was told to leave out.
  R.drawRoof2D(ctx, toS, ROOF, {}, weldEnv([[[0.6, 0.8], [0.7, 0.25]], [], [], []]));
  // SORTED, because the ORDER is not this check's business: the walk starts
  // after a gap rather than at corner zero, so which surviving piece comes
  // first is a consequence of where the weld is. What is asked here is that
  // the union is one bite and each piece is drawn ONCE.
  const segs = strokedSegs(ctx).filter(s => /^\d+,300->\d+,300$/.test(s)).sort();
  expect('the union is one bite, drawn around once',
    segs.join(' | '), '400,300->450,300 | 560,300->600,300');
});

suite('drawRoof2D', 'a run that wraps past corner zero stays ONE sub-path', R => {
  // THE NOTCH THIS WOULD OTHERWISE LEAVE is not hypothetical: the garage
  // stub's weld sits at the FAR end of its first edge, so what is left runs
  // all the way round THROUGH the ring's first point -- and a walk that
  // began at corner zero would break it there, butt against butt, right on
  // the roof's own outside corner. Welding the far half of edge 0 here makes
  // the same shape: three whole edges plus the near half, one continuous run.
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, {}, weldEnv([[[0.5, 1]], [], [], []]));
  const strokePaths = [];
  let cur = null;
  ctx.tape.forEach(e => {
    if (e.op === 'beginPath') { cur = { lifts: 0, stroked: false }; strokePaths.push(cur); return; }
    if (!cur) return;
    if (e.op === 'moveTo') cur.lifts += 1;
    if (e.op === 'stroke') cur.stroked = true;
  });
  const outline = strokePaths.filter(p => p.stroked)[0];
  expect('the surviving outline lifts the pen exactly once -- at its start',
    outline && outline.lifts, 1);
  // And it really is the whole of what is left, not a shortened run.
  expect('four pieces of edge, end to end', strokedSegs(ctx).filter(s =>
    ['400,300->500,300', '600,300->600,440', '600,440->400,440', '400,440->400,300']
      .includes(s)).length, 4);
});

// ── AND A GABLE'S WALL LINE COMES IN BY ITS OWN EDGE'S OVERHANG ──────────
//
// `overhang` is one number for the whole roof and was the whole truth until a
// roof carried a FLUSH gable and a RAKED one at once. The tie piece is the
// first: measured, a 6 x 3 footprint pulled in two feet on every side is
// 2 x -1 -- signed area +36 -> -4, an inside-out ring -- and the plan drew
// that fold as a 2 x 1 box of lines that are not anything in the building.
const VARI = {
  ...ROOF,
  // RECT, with edge 0 raked two feet and edges 2 and 3 flush against
  // something. The env's offsetOutline here is a corner-wise shrink, so the
  // variable one is given the same shape of answer per edge.
  edges: ['gable', 'eave', 'gable', 'gable'],
  overhang: 2,
  edgeOverhang: [2, 2, 0, 0],
};
// A SPY, NOT A FAKE WITH COORDINATES. The first cut of this check invented an
// offsetOutlineVariable and then asserted where its output landed, which put
// the check's own arithmetic on trial beside the painter's -- and the
// arithmetic lost: the expectation named a point the fake never produces. The
// painter's job here is to ASK for the per-edge offset and then draw a line
// only for the edges that have one. That is what is measured.
const variEnv = seen => roofEnv({
  offsetOutline: (pts, by) => { if (seen) seen.push(`uniform ${by}`); return pts; },
  offsetOutlineVariable: (pts, dists) => {
    if (seen) seen.push(`variable ${dists.join(',')}`);
    // Each corner pushed to a coordinate that names its own index, so a line
    // drawn between two of them says WHICH ring edge it came from and owes
    // nothing to how an offset is really computed.
    return pts.map((p, i) => ({ x: i, z: 0 }));
  },
});

suite('drawRoof2D', 'a flush gable draws no wall line; a raked one draws its own', R => {
  const seen = [];
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, VARI, {}, variEnv(seen));
  expect('the painter asks for the per-edge offset, by each edge-s own overhang',
    seen.join(' | '), 'variable -2,-2,0,0');
  // Corner i sits at x = i, so ring edge 0 is the segment 0 -> 1.
  const at = i => `${400 + i * 10},300`;
  const wall = strokedSegs(ctx).filter(s => s === `${at(0)}->${at(1)}`);
  expect('the raked gable draws its wall line', wall.length, 1);
  expect('and neither flush gable draws one',
    strokedSegs(ctx).some(s => s === `${at(2)}->${at(3)}` || s === `${at(3)}->${at(0)}`), false);
});

suite('drawRoof2D', 'an edgeOverhang that does not match the ring is not trusted', R => {
  const short = recordingCtx();
  R.drawRoof2D(short, toS, { ...VARI, edgeOverhang: [2, 2] }, {}, variEnv());
  const uniform = recordingCtx();
  R.drawRoof2D(uniform, toS, { ...VARI, edgeOverhang: undefined }, {}, variEnv());
  // Both must have taken the UNIFORM call -- the point of the check is that a
  // malformed array is not merely clamped, it is not believed at all.
  expect('a short array falls back to the one number the roof has always had',
    JSON.stringify(strokedSegs(short)), JSON.stringify(strokedSegs(uniform)));
});

suite('drawRoof2D', 'an old file with no per-edge array takes the ORIGINAL uniform call', R => {
  const seen = [];
  const env = roofEnv({
    offsetOutline: (pts, by) => { seen.push(['uniform', by]); return pts.map(p => ({ x: p.x - by, z: p.z - by })); },
    offsetOutlineVariable: (pts, d) => { seen.push(['variable', d.join(',')]); return pts; },
  });
  R.drawRoof2D(recordingCtx(), toS, { ...ROOF, edges: ['gable', 'eave', 'eave', 'eave'] }, {}, env);
  expect('offsetOutline, by the roof s overhang', JSON.stringify(seen), '[["uniform",-1]]');
});

suite('drawRoof2D', 'an opening in a roof is a hole, dotted like the roof itself', R => {
  const hole = [{ x: 5, z: 5 }, { x: 9, z: 5 }, { x: 9, z: 9 }, { x: 5, z: 9 }];
  const ctx = recordingCtx();
  R.drawRoof2D(ctx, toS, ROOF, {}, roofEnv({ surfaceOpeningsFor: () => [{ points: hole }] }));
  // Vertex dots are filled too, so count the even-odd body fill on its own
  // rather than every fill on the tape.
  expect('one even-odd fill covers both rings',
    calls(ctx, 'fill').filter(a => a[0] === 'evenodd').length, 1);
  expect('roof corners and hole corners are both dotted', count(ctx, 'arc'), 8);
});

// ── drawOutlines2D: the scope colours, the marks, and the live trace ──
const OUT_COLORS = {
  boneyard: '#c33', level: '#36c',
  garageBoneyard: '#e83', garageLevel: '#93c',
  traceHouse: '#d22', traceAttached: '#28d',
};
const square = (x, z, w) => [{ x, z }, { x: x + w, z }, { x: x + w, z: z + w }, { x, z: z + w }];
const OUTLINE = { id: 'o1', points: square(0, 0, 10) };
const outlinesEnv = over => ({
  isPrinting: false,
  boneyardActive: false,
  colors: OUT_COLORS,
  outlines: [OUTLINE],
  boneyardOutlines: [],
  isSelected: () => false,
  showHandles: false,
  segmentCount: outline => outline.points.length,
  segment: (outline, i) => ({
    start: outline.points[i],
    end: outline.points[(i + 1) % outline.points.length],
  }),
  controlPoint: () => ({ x: 0, z: 0 }),
  geometryFor: () => ({ center: { x: 5, z: 0 }, ux: 1, uz: 0 }),
  label: () => '',
  activeTool: 'select', fenestrationType: 'window', snapPt: null,
  markPlacement: () => null,
  outlineDrawing: false, outlinePoints: [], outlineStart: null, outlineGarage: null,
  frozenEnd: null,
  ...over,
});

suite('drawOutlines2D', 'outlines are a working aid, not part of a print', R => {
  const ctx = recordingCtx();
  R.drawOutlines2D(ctx, toS, outlinesEnv({ isPrinting: true }));
  expect('nothing painted', ctx.tape.length, 0);
});

suite('drawOutlines2D', 'the scope colours are the red/blue all-levels language', R => {
  const strokeOn = (boneyardActive, garage) => {
    const ctx = recordingCtx();
    R.drawOutlines2D(ctx, toS, outlinesEnv({
      boneyardActive,
      outlines: [{ ...OUTLINE, garage }],
      boneyardOutlines: [{ ...OUTLINE, garage }],
    }));
    return sets(ctx, 'strokeStyle');
  };
  expect('a level edit is local, so BLUE', strokeOn(false, false).includes(OUT_COLORS.level), true);
  expect('a boneyard edit moves every level, so RED', strokeOn(true, false).includes(OUT_COLORS.boneyard), true);
  expect('a garage on a level is one shade over', strokeOn(false, true).includes(OUT_COLORS.garageLevel), true);
  expect('and on the boneyard likewise', strokeOn(true, true).includes(OUT_COLORS.garageBoneyard), true);
});

suite('drawOutlines2D', 'the boneyard shows the masters, not the level outlines', R => {
  const ctx = recordingCtx();
  let askedFor = [];
  R.drawOutlines2D(ctx, toS, outlinesEnv({
    boneyardActive: true,
    outlines: [{ ...OUTLINE, id: 'level' }],
    boneyardOutlines: [{ ...OUTLINE, id: 'master' }],
    segmentCount: outline => { askedFor.push(outline.id); return outline.points.length; },
  }));
  expect('only the master is drawn', [...new Set(askedFor)].join(','), 'master');
});

suite('drawOutlines2D', 'a half-drawn outline of one point is skipped', R => {
  const ctx = recordingCtx();
  R.drawOutlines2D(ctx, toS, outlinesEnv({ outlines: [{ id: 'o', points: [{ x: 0, z: 0 }] }] }));
  expect('nothing painted', painted(ctx), false);
});

suite('drawOutlines2D', 'a selected outline is drawn heavier', R => {
  const widthWhen = selected => {
    const ctx = recordingCtx();
    R.drawOutlines2D(ctx, toS, outlinesEnv({ isSelected: () => selected }));
    return Math.max(...sets(ctx, 'lineWidth'));
  };
  expect('heavier when picked', widthWhen(true) > widthWhen(false), true);
});

suite('drawOutlines2D', 'a bulged edge curves; a straight one does not', R => {
  const ctx = recordingCtx();
  R.drawOutlines2D(ctx, toS, outlinesEnv({
    segment: (outline, i) => ({
      start: outline.points[i],
      end: outline.points[(i + 1) % outline.points.length],
      bulge: i === 0 ? 0.4 : 0,
    }),
    controlPoint: () => ({ x: 5, z: -3 }),
  }));
  expect('one edge is an arc', count(ctx, 'arc'), 1);
  expect('not a quadratic', count(ctx, 'quadraticCurveTo'), 0);
  expect('about a centre below the chord', calls(ctx, 'arc')[0][1] < 300, true);
});

// NOT ANY MORE (jb, 9 Dec 2026): the purple word is gone, and a ROOM TAG
// named GARAGE with its area names the garage instead (model/08).
suite('drawOutlines2D', 'a garage outline writes no word on itself', R => {
  const plain = recordingCtx();
  R.drawOutlines2D(plain, toS, outlinesEnv());
  expect('a house does not', count(plain, 'fillText'), 0);
  const garage = recordingCtx();
  R.drawOutlines2D(garage, toS, outlinesEnv({ outlines: [{ ...OUTLINE, garage: true }] }));
  expect('nor does a garage', count(garage, 'fillText'), 0);
});

suite('drawOutlines2D', 'handles appear only when the page asks for them', R => {
  const handlesWhen = showHandles => {
    const ctx = recordingCtx();
    R.drawOutlines2D(ctx, toS, outlinesEnv({ showHandles }));
    return count(ctx, 'fillRect');
  };
  expect('off', handlesWhen(false), 0);
  expect('on, one per corner', handlesWhen(true), 4);
});

suite('drawOutlines2D', 'an outline carries its own fenestration marks', R => {
  const ctx = recordingCtx();
  R.drawOutlines2D(ctx, toS, outlinesEnv({
    outlines: [{ ...OUTLINE, marks: [{ widthFt: 3, type: 'door' }, { widthFt: 3, type: 'window' }] }],
  }));
  expect('both marks lettered', calls(ctx, 'fillText').map(a => a[0]).join(''), 'DW');
});

// The ghost mark under the cursor: four separate conditions gate it.
const ghostEnv = over => outlinesEnv({
  boneyardActive: true,
  boneyardOutlines: [OUTLINE],
  activeTool: 'fenestration',
  fenestrationType: 'window',
  snapPt: { x: 5, z: 0 },
  markPlacement: () => ({ edgeId: 'e0', offsetFt: 2, widthFt: 3, outline: OUTLINE }),
  ...over,
});

suite('drawOutlines2D', 'the fenestration ghost is drawn faint under the cursor', R => {
  const ctx = recordingCtx();
  R.drawOutlines2D(ctx, toS, ghostEnv());
  expect('a ghost letter', calls(ctx, 'fillText').map(a => a[0]).join(''), 'W');
  expect('drawn faint', sets(ctx, 'globalAlpha').includes(0.55), true);
  expect('and the alpha is put back', sets(ctx, 'globalAlpha').pop(), 1);
});

suite('drawOutlines2D', 'each of the ghost gates turns it off on its own', R => {
  const ghosted = over => {
    const ctx = recordingCtx();
    R.drawOutlines2D(ctx, toS, ghostEnv(over));
    return sets(ctx, 'globalAlpha').includes(0.55);
  };
  expect('off the boneyard', ghosted({ boneyardActive: false, outlines: [OUTLINE] }), false);
  expect('with another tool', ghosted({ activeTool: 'select' }), false);
  expect('placing stairs rather than an opening', ghosted({ fenestrationType: 'stairs' }), false);
  expect('with nothing under the cursor', ghosted({ snapPt: null }), false);
  expect('where the placement is refused', ghosted({ markPlacement: () => ({ error: 'no edge' }) }), false);
  expect('but on, with all five satisfied', ghosted({}), true);
});

// The live trace.
const traceEnv = over => outlinesEnv({
  outlines: [],
  outlineDrawing: true,
  outlinePoints: square(0, 0, 10).slice(0, 3),
  outlineStart: { x: 0, z: 0 },
  snapPt: { x: 12, z: 8 },
  ...over,
});

suite('drawOutlines2D', 'the trace wears its own top-bar colour, not the edit-scope one', R => {
  const traceColour = outlineGarage => {
    const ctx = recordingCtx();
    R.drawOutlines2D(ctx, toS, traceEnv({ outlineGarage }));
    return sets(ctx, 'strokeStyle');
  };
  expect('a house trace is HOUSE red', traceColour(null).includes(OUT_COLORS.traceHouse), true);
  expect('an attached garage is BLUE', traceColour('attached').includes(OUT_COLORS.traceAttached), true);
  expect('a detached one is PURPLE', traceColour('detached').includes(OUT_COLORS.garageLevel), true);
});

suite('drawOutlines2D', 'a rubber band runs from the last corner to the cursor', R => {
  const ctx = recordingCtx();
  R.drawOutlines2D(ctx, toS, traceEnv());
  expect('the band reaches the cursor', JSON.stringify(calls(ctx, 'lineTo').pop()), '[520,380]');
});

suite('drawOutlines2D', 'a frozen end wins over the cursor, so a typed length holds', R => {
  const ctx = recordingCtx();
  R.drawOutlines2D(ctx, toS, traceEnv({ frozenEnd: { x: 4, z: 0 } }));
  expect('the band goes to the frozen end', JSON.stringify(calls(ctx, 'lineTo').pop()), '[440,300]');
});

suite('drawOutlines2D', 'with no cursor at all the trace is just its placed corners', R => {
  const ctx = recordingCtx();
  R.drawOutlines2D(ctx, toS, traceEnv({ snapPt: null }));
  expect('two lines for three corners', count(ctx, 'lineTo'), 2);
});

suite('drawOutlines2D', 'a house rings its start once it can close; an attached garage also rings its end', R => {
  const rings = over => {
    const ctx = recordingCtx();
    R.drawOutlines2D(ctx, toS, traceEnv(over));
    return count(ctx, 'arc');
  };
  expect('two corners cannot close yet', rings({ outlinePoints: square(0, 0, 10).slice(0, 2) }), 0);
  expect('three corners ring the start', rings({}), 1);
  expect('an attached garage of three rings only the start', rings({ outlineGarage: 'attached' }), 1);
  expect('at four it rings its last point too, because it finishes there',
    rings({ outlineGarage: 'attached', outlinePoints: square(0, 0, 10) }), 2);
  expect('a detached garage of four still rings only the start',
    rings({ outlineGarage: 'detached', outlinePoints: square(0, 0, 10) }), 1);
});

// ── drawWallSeg2D: the assembly, the reference line, and the two modes ──
// The real wall table, not a stub: an ICF's three layers and a stud wall's
// one are the thing being drawn, so inventing a table here would test the
// invention. wall-types.js reads nothing but its own window slot.
const WALL_TYPES = (() => {
  const w = {};
  new Function('window', fs.readFileSync(path.join(__dirname, '..', 'wall-types.js'), 'utf8'))(w);
  return w.DraftWallTypes.WALL_TYPES;
})();
const wallEnv = { wallTypes: WALL_TYPES };
const WALL = { start: { x: 0, z: 0 }, end: { x: 10, z: 0 } };
const typeOf = id => WALL_TYPES.find(w => w.id === id);

suite('drawWallSeg2D', 'a wall with no length is not drawn', R => {
  const ctx = recordingCtx();
  R.drawWallSeg2D(ctx, toS, { start: { x: 5, z: 5 }, end: { x: 5, z: 5 } }, false, null, null, wallEnv);
  expect('nothing painted', ctx.tape.length, 0);
});

// THE CENTRELINE END DOTS ARE FOR EDITING (jb, 3 Dec 2026: "lets not show
// those, just for editing not on printin"): MODEL draws one at each end, a
// LAYOUT sheet (isPrinting) none.
suite('drawWallSeg2D', 'centreline end dots on the board, none on a printed sheet', R => {
  const dots = env => {
    const ctx = recordingCtx();
    R.drawWallSeg2D(ctx, toS, WALL, false, null, 'both', env);
    return count(ctx, 'arc');
  };
  expect('MODEL: a dot at each end', dots(wallEnv), 2);
  expect('printing: no dots', dots({ ...wallEnv, isPrinting: true }), 0);
});

suite('drawWallSeg2D', 'an unknown wall type falls back to the 2x6 stud wall', R => {
  const spanOf = wallType => {
    const ctx = recordingCtx();
    R.drawWallSeg2D(ctx, toS, { ...WALL, wallType }, false, null, null, wallEnv);
    const { min, max } = spanY(ctx);
    return max - min;
  };
  expect('a wall type nobody defined is drawn as the default',
    spanOf('no_such_wall'), spanOf('stud_2x6'));
  expect('and that default is the second entry, not the first',
    spanOf('no_such_wall') === spanOf('stud_2x4'), false);
});

suite('drawWallSeg2D', 'the assembly is drawn its own thickness wide', R => {
  const spanOf = wallType => {
    const ctx = recordingCtx();
    R.drawWallSeg2D(ctx, toS, { ...WALL, wallType }, false, null, null, wallEnv);
    const { min, max } = spanY(ctx);
    return Math.round((max - min) * 100) / 100;
  };
  // 10 screen px per foot, so inches/12*10 px.
  expect('a 2x4 is 3.5in wide', spanOf('stud_2x4'), Math.round(3.5 / 12 * 10 * 100) / 100);
  expect('an ICF is 11.25in wide', spanOf('icf'), Math.round(11.25 / 12 * 10 * 100) / 100);
});

suite('drawWallSeg2D', 'the reference line says which side of the drawn line the wall fills', R => {
  const bandFor = refLine => {
    const ctx = recordingCtx();
    R.drawWallSeg2D(ctx, toS, { ...WALL, wallType: 'concrete_8', refLine }, false, null, null, wallEnv);
    return spanY(ctx);
  };
  // The drawn line runs along z=0, which projects to y=300.
  const left = bandFor('left'), right = bandFor('right'), centre = bandFor('center');
  // 'left' means the drawn line is the exterior left face and the body fills
  // to +perp, which for a wall running east is the LOW screen-y edge. Reading
  // that the other way round failed this check against correct code.
  expect('left-referenced, the line IS the face the body grows from', left.min, 300);
  expect('right-referenced, the body grows the other way', right.max, 300);
  expect('centred, the line is in the middle', Math.round((centre.min + centre.max) / 2), 300);
  expect('and all three are the same thickness',
    Math.round(left.max - left.min), Math.round(right.max - right.min));
});

suite('drawWallSeg2D', 'a listing plan fills every layer solid, with no pattern', R => {
  // Movie, 1 Oct: "the walls should be SOLID FILL on the REAL ESTATE PLANS
  // ... Construction plans only lines and not filled walls".
  const fillsFor = (wallType, env) => {
    const ctx = recordingCtx();
    R.drawWallSeg2D(ctx, toS, { ...WALL, wallType }, false, null, 'fill', env);
    const styles = [];
    let style = null;
    ctx.tape.forEach(entry => {
      if (entry.op === 'set' && entry.prop === 'fillStyle') style = entry.value;
      if (entry.op === 'fill') styles.push(style);
    });
    return { styles, strokes: ctx.tape.filter(e => e.op === 'stroke').length };
  };
  const solid = fillsFor('icf', { ...wallEnv, solid: true });
  expect('every one of an ICF\'s three layers is filled', solid.styles.length, 3);
  expect('each with the edge ink', solid.styles.every(s => s === '#1d1f20'), true);
  expect('and no hatch is stroked inside them', solid.strokes, 0);
  const plain = fillsFor('stud_2x6', wallEnv);
  expect('a construction plan\'s stud wall is still paper', plain.styles.join(), '#ffffff');
});

suite('drawWallSeg2D', 'every layer edge is drawn, so a three-layer wall has four', R => {
  // Counted on the boundary pass: the hatch inside each layer strokes too,
  // and counting those made an ICF look like five extra boundaries.
  const edgesFor = wallType => {
    const ctx = recordingCtx();
    R.drawWallSeg2D(ctx, toS, { ...WALL, wallType }, false, null, null, wallEnv);
    const lines = boundaryPass(ctx).tape.filter(e => e.op === 'lineTo');
    // Two of them are the end caps; the rest are layer boundaries.
    return lines.length - 2;
  };
  expect('a one-layer wall has two faces', edgesFor('stud_2x6'), 2);
  expect('a three-layer ICF has four', edgesFor('icf'), 4);
  expect('and an insulated wall likewise', edgesFor('insulation_6'),
    typeOf('insulation_6').layers.length + 1);
});

suite('drawWallSeg2D', 'fill mode stops before the black boundary lines', R => {
  const full = recordingCtx();
  R.drawWallSeg2D(full, toS, { ...WALL, wallType: 'icf' }, false, null, null, wallEnv);
  const filled = recordingCtx();
  R.drawWallSeg2D(filled, toS, { ...WALL, wallType: 'icf' }, false, null, 'fill', wallEnv);
  expect('the full pass draws the ink', sets(full, 'strokeStyle').includes('#1d1f20'), true);
  expect('fill mode does not', sets(filled, 'strokeStyle').includes('#1d1f20'), false);
  expect('and it draws no endpoint dots either', count(filled, 'arc'), 0);
});

suite('drawWallSeg2D', 'stroke mode draws the lines without the layer fills', R => {
  const stroked = recordingCtx();
  R.drawWallSeg2D(stroked, toS, { ...WALL, wallType: 'concrete_8' }, false, null, 'stroke', wallEnv);
  const full = recordingCtx();
  R.drawWallSeg2D(full, toS, { ...WALL, wallType: 'concrete_8' }, false, null, null, wallEnv);
  expect('the full pass fills the concrete', count(full, 'fill') > count(stroked, 'fill'), true);
  expect('stroke mode still draws the boundaries', sets(stroked, 'strokeStyle').includes('#1d1f20'), true);
});

suite('drawWallSeg2D', 'each layer material is filled in its own colour', R => {
  const ctx = recordingCtx();
  R.drawWallSeg2D(ctx, toS, { ...WALL, wallType: 'icf' }, false, null, null, wallEnv);
  const fills = sets(ctx, 'fillStyle');
  expect('concrete grey', fills.some(f => String(f).startsWith('rgba(182,182,182')), true);
  expect('insulation blue', fills.some(f => String(f).startsWith('rgba(205,228,248')), true);
});

suite('drawWallSeg2D', 'a stud bay is white, not tinted, so it reads as a cavity', R => {
  const ctx = recordingCtx();
  R.drawWallSeg2D(ctx, toS, { ...WALL, wallType: 'stud_2x6' }, false, null, null, wallEnv);
  expect('white', sets(ctx, 'fillStyle').includes('#ffffff'), true);
});

suite('drawWallSeg2D', 'a preview is faint and carries no endpoint dots', R => {
  const preview = recordingCtx();
  R.drawWallSeg2D(preview, toS, { ...WALL, wallType: 'stud_2x6' }, true, null, null, wallEnv);
  expect('no dots', count(preview, 'arc'), 0);
  expect('and the ink is faint', sets(preview, 'strokeStyle').includes('rgba(29,31,32,0.45)'), true);
});

suite('drawWallSeg2D', 'a committed wall dots both ends of its centreline', R => {
  const ctx = recordingCtx();
  R.drawWallSeg2D(ctx, toS, { ...WALL, wallType: 'stud_2x6' }, false, null, null, wallEnv);
  expect('two dots', count(ctx, 'arc'), 2);
  const centres = calls(ctx, 'arc').map(a => `${a[0]},${a[1]}`).join(' ');
  expect('one on each end, on the drawn line', centres, '400,300 500,300');
});

suite('drawWallSeg2D', 'an unjoined wall is capped at both ends', R => {
  const ctx = recordingCtx();
  R.drawWallSeg2D(ctx, toS, { ...WALL, wallType: 'stud_2x6' }, false, null, null, wallEnv);
  // Both caps run across the assembly at x=400 and x=500 respectively.
  const across = calls(ctx, 'moveTo').filter((a, i) => calls(ctx, 'lineTo')[i]
    && calls(ctx, 'lineTo')[i][0] === a[0]);
  expect('two end caps', across.length >= 2, true);
});

// ── drawWallSeg2D's two colours: the skin this painter used to ignore ──
//
// The night page is '#1d1f20' and so was the hardcoded boundary line.
// Contrast 1.00 -- an end cap crossing bare paper was drawn in invisible ink,
// and the wall read as a bare white slab on a black page. These checks are
// what makes the pair a decision the CALLER owns.
//
// The three suites above -- white stud bay, faint preview ink, dotted ends --
// pass `wallEnv`, which carries no colours at all. They are therefore already
// the fallback checks, and they are left exactly as they were on purpose: the
// fallbacks ARE the old literals, so an untouched check still passing is the
// evidence that the day skin did not move.
const wallSkin = {
  ...wallEnv,
  colors: {
    wall: '#112233', wallPreview: '#445566',
    wallEdge: '#778899', wallEdgePreview: '#aabbcc',
  },
};

suite('drawWallSeg2D', 'the body and the boundary take their colours from the env', R => {
  const ctx = recordingCtx();
  R.drawWallSeg2D(ctx, toS, { ...WALL, wallType: 'stud_2x6' }, false, null, null, wallSkin);
  expect('the stud bay is filled with draw-wall', sets(ctx, 'fillStyle').includes('#112233'), true);
  expect('the boundary is stroked with draw-wall-edge', sets(ctx, 'strokeStyle').includes('#778899'), true);
  expect('and the white literal is gone', sets(ctx, 'fillStyle').includes('#ffffff'), false);
  expect('as is the black one', sets(ctx, 'strokeStyle').includes('#1d1f20'), false);
});

suite('drawWallSeg2D', 'a preview takes the preview pair, not the committed one', R => {
  const ctx = recordingCtx();
  R.drawWallSeg2D(ctx, toS, { ...WALL, wallType: 'stud_2x6' }, true, null, null, wallSkin);
  expect('faint body', sets(ctx, 'fillStyle').includes('#445566'), true);
  expect('faint boundary', sets(ctx, 'strokeStyle').includes('#aabbcc'), true);
  expect('the committed body is not used', sets(ctx, 'fillStyle').includes('#112233'), false);
});

// The dots sit ON the wall body, so they must follow the line, not the poche.
// Under the night skin the body is nearly the page and the line is nearly the
// ink: take the wrong one and both dots vanish into the wall they mark.
suite('drawWallSeg2D', 'the endpoint dots follow the edge colour, not the body', R => {
  const ctx = recordingCtx();
  R.drawWallSeg2D(ctx, toS, { ...WALL, wallType: 'stud_2x6' }, false, null, null, wallSkin);
  const fills = sets(ctx, 'fillStyle');
  expect('two dots drawn', count(ctx, 'arc'), 2);
  expect('the last fill set is the edge colour', fills[fills.length - 1], '#778899');
});

// ── drawWallSeg2D's joins: the half of the painter nothing reached ──
// THIS PATH RUNS ON EVERY COMMITTED WALL IN THE LIVE PAGE. Do not delete it.
//
// MODEL.dc.html passes real joins at 6520/6521 and 6726/6727 -- every
// committed wall, twice each, fill and stroke. joins = null appears only at
// 6728 and 6731, the pending wall chain and the preview segment, so butted
// ends are the exception for in-progress geometry rather than the rule.
//
// An earlier version of this comment had that backwards, and said the path
// was unreachable. The measurement behind it was right and the conclusion
// inverted: the checks above passed null too, so deleting mitring outright
// left all 244 assertions passing. What that measured was the blindness of
// the tests, NOT that the code was dormant -- and a comment claiming dormancy
// is how live code gets deleted on a green suite. The most-used painter's
// most intricate branch was exercised on every wall in production with
// nothing testing it, which is the paintNote shape one level up.
//
// joins is a Map keyed by the shared POINT OBJECT, and the painter compares
// with ===, so two segments must literally share one endpoint object.
const joined = (type, extra) => {
  const P0 = { x: 0, z: 0 }, P1 = { x: 10, z: 0 }, P2 = { x: 10, z: 10 };
  const a = { start: P0, end: P1, wallType: 'stud_2x6' };
  const b = { start: P1, end: P2, wallType: 'stud_2x6' };
  const join = type === 'tee'
    ? { type: 'tee', host: [{ seg: b, at: 'start' }], stem: { seg: a, at: 'end' }, entries: [] }
    : { type, entries: [{ seg: a, at: 'end' }, { seg: b, at: 'start' }] };
  return { a, b, P1, joins: new Map([[P1, { ...join, ...extra }]]) };
};
const endGeometry = (R, seg, joins) => {
  const ctx = recordingCtx();
  R.drawWallSeg2D(ctx, toS, seg, false, joins, null, wallEnv);
  return boundaryPass(ctx).tape
    .filter(e => e.op === 'moveTo' || e.op === 'lineTo')
    .map(e => `${Math.round(e.args[0] * 10) / 10},${Math.round(e.args[1] * 10) / 10}`);
};

suite('drawWallSeg2D', 'a corner join mitres the end instead of capping it square', R => {
  const { a, joins } = joined('miter');
  const butted = endGeometry(R, a, null);
  const mitred = endGeometry(R, a, joins);
  expect('the drawn geometry changes', butted.join(' ') === mitred.join(' '), false);
  // A square cap puts every point at the shared end on one x; a mitre does not.
  const atEnd = xs => xs.filter(p => Number(p.split(',')[0]) >= 499).length;
  expect('the butted wall ends square on the vertex', atEnd(butted) > 0, true);
  expect('the mitred one runs past it on one face', mitred.some(p => Number(p.split(',')[0]) > 500), true);
});

suite('drawWallSeg2D', 'a resolved join suppresses the end cap; an unresolved one keeps it', R => {
  const { a, joins } = joined('miter');
  const capped = endGeometry(R, a, null).length;
  const resolved = endGeometry(R, a, joins).length;
  expect('the mitred end drops its cap line', resolved < capped, true);
});

suite('drawWallSeg2D', 'an unrecognised join type falls through to mitring', R => {
  // The painter branches on tee / continuation / multi / none and lets
  // everything else mitre. That tolerance is load-bearing -- _wallJoins emits
  // `miter` and the painter never names it -- but it also means a MISSPELLED
  // or invented type mitres silently. It hid a wrong type name in this very
  // file, and in DEFINITIONS, for half a day. Pinned so the behaviour is a
  // decision rather than an accident.
  const { a, joins } = joined('miter');
  const { a: a2, joins: j2 } = joined('corner');   // a kind nothing produces
  expect('the invented kind is drawn exactly as a miter',
    endGeometry(R, a2, j2).join(' '), endGeometry(R, a, joins).join(' '));
});

suite('drawWallSeg2D', 'a join of type none is no join at all', R => {
  const { a, joins } = joined('none');
  expect('drawn exactly as an unjoined wall', endGeometry(R, a, joins).join(' '), endGeometry(R, a, null).join(' '));
});

suite('drawWallSeg2D', 'a join naming other segments entirely is ignored', R => {
  const { a, P1 } = joined('miter');
  const stranger = { start: { x: 50, z: 50 }, end: { x: 60, z: 50 }, wallType: 'stud_2x6' };
  const joins = new Map([[P1, { type: 'miter', entries: [{ seg: stranger, at: 'start' }] }]]);
  expect('and the wall is capped as before',
    endGeometry(R, a, joins).join(' '), endGeometry(R, a, null).join(' '));
});

// A continuation is COLLINEAR -- one wall carrying on into the next. Built
// with a perpendicular peer it is not a continuation at all, and asserting
// against that fixture failed against correct code.
const collinear = (peerType = 'stud_2x6') => {
  const P0 = { x: 0, z: 0 }, P1 = { x: 10, z: 0 }, P2 = { x: 20, z: 0 };
  const a = { start: P0, end: P1, wallType: 'stud_2x6' };
  const b = { start: P1, end: P2, wallType: peerType };
  return {
    a,
    joins: new Map([[P1, {
      type: 'continuation',
      entries: [{ seg: a, at: 'end' }, { seg: b, at: 'start' }],
    }]]),
  };
};

suite('drawWallSeg2D', 'a continuation into an equal wall is seamless -- no cap, no transition', R => {
  const { a, joins } = collinear();
  const capped = endGeometry(R, a, null);
  const continued = endGeometry(R, a, joins);
  expect('the cap is gone', continued.length < capped.length, true);
  expect('and nothing is drawn past the vertex',
    continued.every(p => Number(p.split(',')[0]) <= 500), true);
});

suite('drawWallSeg2D', 'a continuation into a THICKER wall shows only the face transition', R => {
  // The documented case: a full cap would cut through the other wall, and no
  // transition at all would leave the wider profile hanging open.
  const { a, joins } = collinear('icf');
  const seamless = endGeometry(R, collinear().a, collinear().joins);
  const stepped = endGeometry(R, a, joins);
  expect('a step is drawn where the equal join drew nothing', stepped.length > seamless.length, true);
  expect('and it reaches the thicker wall\'s face', stepped.some(p => {
    const y = Number(p.split(',')[1]);
    return Math.abs(y - 300) > (5.5 / 12 * 10) / 2 + 0.01;
  }), true);
});

suite('drawWallSeg2D', 'a tee resolves for the host and clips the stem to its face', R => {
  const { a, b, joins } = joined('tee');
  const hostGeom = endGeometry(R, b, joins);
  const stemGeom = endGeometry(R, a, joins);
  expect('the host loses no geometry to the stem', hostGeom.length > 0, true);
  expect('the stem is drawn differently from an unjoined wall',
    stemGeom.join(' ') === endGeometry(R, a, null).join(' '), false);
});

// A CORNER IS A CORNER WHICHEVER WAY ITS WALLS WERE DRAWN (Movie, 20 Oct:
// "when it blends the corner it wraps it funny it should be a 90 black line
// corner on each corner not how it looks folded over"). A trim or a joined
// pair of loose ends leaves both walls ending at the corner -- or both
// starting there -- and the faces have to be paired the other way round.
const cornerBothWays = (R, refLine) => {
  const P0 = { x: 0, z: 0 }, P1 = { x: 10, z: 0 }, P2 = { x: 10, z: 10 };
  const a = { start: P0, end: P1, wallType: 'stud_2x6', refLine };
  const chained = { start: P1, end: P2, wallType: 'stud_2x6', refLine };
  // The same wall drawn the other way: the same faces, its normal flipped,
  // so a left-referenced wall becomes a right-referenced one.
  const flip = { left: 'right', right: 'left', center: 'center' }[refLine];
  const reversed = { start: P2, end: P1, wallType: 'stud_2x6', refLine: flip };
  const one = endGeometry(R, a, new Map([[P1, { type: 'miter', entries: [{ seg: a, at: 'end' }, { seg: chained, at: 'start' }] }]]));
  const two = endGeometry(R, a, new Map([[P1, { type: 'miter', entries: [{ seg: a, at: 'end' }, { seg: reversed, at: 'end' }] }]]));
  return { one, two };
};
suite('drawWallSeg2D', 'both walls ending at a corner mitre it as a chain does: centred walls', R => {
  const { one, two } = cornerBothWays(R, 'center');
  expect('the same square corner', two.join(' '), one.join(' '));
});
suite('drawWallSeg2D', 'both walls ending at a corner mitre it as a chain does: walls drawn on a face', R => {
  const { one, two } = cornerBothWays(R, 'left');
  expect('the same square corner', two.join(' '), one.join(' '));
});

suite('drawWallSeg2D', 'a mitre longer than the limit falls back to a square cap', R => {
  // Two nearly collinear walls: the mitre spike runs away, and the painter
  // refuses it past 8x the thicker assembly rather than drawing a spear.
  const P0 = { x: 0, z: 0 }, P1 = { x: 10, z: 0 }, P2 = { x: 20, z: 0.0005 };
  const a = { start: P0, end: P1, wallType: 'stud_2x6' };
  const b = { start: P1, end: P2, wallType: 'stud_2x6' };
  const joins = new Map([[P1, { type: 'miter', entries: [{ seg: a, at: 'end' }, { seg: b, at: 'start' }] }]]);
  const drawn = endGeometry(R, a, joins);
  expect('nothing runs off to infinity',
    drawn.every(p => Math.abs(Number(p.split(',')[0])) < 1000), true);
});

// ── drawCutMarks2D / drawCutPreview2D ──
// Lifted out of _drawCuts2D, which was four unrelated things in one function:
// the cuts, the elevation-mark grab handles, the turtle, and TOY MODE's grip
// tabs -- two of them clearing and rebuilding hit regions on the same
// traversal. Only the cuts came; hit-region building is component state and
// does not belong in a module whose contract forbids it.
const CUT = {
  id: 1, name: 'S1', elev: 0, auto: false,
  startPt: { x: 0, z: 0 }, endPt: { x: 20, z: 0 }, dirVec: { x: 0, z: -1 },
};
const cutEnv = over => ({
  bubbleStyle: 'tucked',
  lineSpan: (start, end) => ({ start, end }),
  autoCuts: [],
  cuts: [CUT],
  cutColor: '#4a6', bubbleFill: '#0f0f0f',
  ...over,
});

suite('drawCutMarks2D', 'no cuts, nothing painted', R => {
  const ctx = recordingCtx();
  R.drawCutMarks2D(ctx, toS, cutEnv({ cuts: [] }));
  expect('nothing on the tape but the save/restore pair', painted(ctx), false);
});

suite('drawCutMarks2D', 'a cut is a dashed line with a bubble at each end', R => {
  const ctx = recordingCtx();
  R.drawCutMarks2D(ctx, toS, cutEnv());
  expect('the line is dashed', calls(ctx, 'setLineDash').some(a => JSON.stringify(a[0]) === '[8,5]'), true);
  expect('two bubbles', count(ctx, 'arc'), 2);
  expect('each labelled with the cut name', calls(ctx, 'fillText').map(a => a[0]).join(','), 'S1,S1');
});

suite('drawCutMarks2D', 'hairlines land on the half-pixel grid', R => {
  const ctx = recordingCtx();
  R.drawCutMarks2D(ctx, toS, cutEnv());
  // The dashed run is the first moveTo/lineTo pair; both must sit on .5 so the
  // dashes stay crisp instead of antialiasing into two washed-out rows.
  const first = calls(ctx, 'moveTo')[0];
  expect('x on the half pixel', Math.abs(first[0] % 1), 0.5);
  expect('y on the half pixel', Math.abs(first[1] % 1), 0.5);
});

suite('drawCutMarks2D', 'a hand-placed cut runs clear across the plan; a standard elevation keeps its ends', R => {
  let askedFor = 0;
  R.drawCutMarks2D(recordingCtx(), toS, cutEnv({
    lineSpan: (start, end) => { askedFor += 1; return { start, end }; },
  }));
  expect('the span is asked for', askedFor, 1);
  askedFor = 0;
  R.drawCutMarks2D(recordingCtx(), toS, cutEnv({
    cuts: [], autoCuts: [{ ...CUT, auto: true }],
    lineSpan: () => { askedFor += 1; return { start: CUT.startPt, end: CUT.endPt }; },
  }));
  expect('and never for a standard elevation', askedFor, 0);
});

suite('drawCutMarks2D', 'the office picks the triangle style, and the two differ', R => {
  const shapeOf = bubbleStyle => {
    const ctx = recordingCtx();
    R.drawCutMarks2D(ctx, toS, cutEnv({ bubbleStyle }));
    return ctx.tape.filter(e => e.op !== 'set').map(e => e.op).join(' ');
  };
  expect('tucked and proud paint differently', shapeOf('tucked') === shapeOf('proud'), false);
});

suite('drawCutMarks2D', 'a long name shrinks to fit rather than growing the bubble', R => {
  const fontFor = name => {
    const ctx = recordingCtx();
    R.drawCutMarks2D(ctx, toS, cutEnv({ cuts: [{ ...CUT, name }] }));
    return sets(ctx, 'font').pop();
  };
  const short = fontFor('S1');
  const long = fontFor('SECTION-THROUGH-STAIR');
  expect('the long name is set smaller', short === long, false);
  expect('and never below the 5px floor',
    Number(long.match(/(\d+(?:\.\d+)?)px/)[1]) >= 5, true);
});

// TWO COLOURS, CHECKED SEPARATELY, and not folded into one check. They come
// off two different palette keys -- the cut ink and the page ground -- and a
// single assertion reading both would pass while either was wired to the
// other. The same pair the fixture painter needed, for the same reason: a
// filled symbol has an interior, and a one-colour audit does not see it.
suite('drawCutMarks2D', 'the cut wears the ink the page handed it', R => {
  const ctx = recordingCtx();
  R.drawCutMarks2D(ctx, toS, cutEnv({ cutColor: '#123456' }));
  expect('stroked in it', sets(ctx, 'strokeStyle').includes('#123456'), true);
  // The bubble lettering and the direction triangle read ctx.strokeStyle back
  // as `ink`, so the ink must reach the FILLS too -- and this is the only
  // check that would notice if that read-back were replaced by a literal.
  expect('and filled in it, which is where the lettering comes from',
    sets(ctx, 'fillStyle').includes('#123456'), true);
  expect('and not in the red it used to be',
    sets(ctx, 'strokeStyle').includes('#b04060'), false);
});

suite('drawCutMarks2D', 'and the bubble is filled with the ground the page handed it', R => {
  const ctx = recordingCtx();
  R.drawCutMarks2D(ctx, toS, cutEnv({ bubbleFill: '#abcdef' }));
  expect('filled in it', sets(ctx, 'fillStyle').includes('#abcdef'), true);
  expect('and not in the white it used to be',
    sets(ctx, 'fillStyle').includes('#fff'), false);
  // THE DISCRIMINATOR. Only the 'tucked' style draws a disc behind a triangle;
  // if this check ever ran on a style with no interior it would pass by
  // drawing nothing, so it has to be shown reaching a real fill.
  expect('the interior is a real fill, distinct from the ink',
    sets(ctx, 'fillStyle').filter(c => c === '#abcdef').length > 0
    && sets(ctx, 'fillStyle').some(c => c !== '#abcdef'), true);
});

suite('drawCutMarks2D', 'the painter cleans up after itself', R => {
  const ctx = recordingCtx();
  R.drawCutMarks2D(ctx, toS, cutEnv());
  expect('saves and restores in pairs', count(ctx, 'save'), count(ctx, 'restore'));
  expect('and leaves no dash pattern running',
    JSON.stringify(calls(ctx, 'setLineDash').pop()[0]), '[]');
});

// ── the cut being placed ──
const previewEnv = over => ({
  phase: 'placing', cutStart: { x: 0, z: 0 }, cutEnd: null,
  snapPt: { x: 10, z: 0 }, drawElev: 0,
  dirLeft: null, dirRight: null, hoverSide: null,
  ...over,
});

suite('drawCutPreview2D', 'idle paints nothing', R => {
  const ctx = recordingCtx();
  R.drawCutPreview2D(ctx, toS, previewEnv({ phase: 'idle' }));
  expect('nothing painted', painted(ctx), false);
});

suite('drawCutPreview2D', 'no start point, nothing to rubber-band from', R => {
  const ctx = recordingCtx();
  R.drawCutPreview2D(ctx, toS, previewEnv({ cutStart: null }));
  expect('nothing painted', painted(ctx), false);
});

suite('drawCutPreview2D', 'while placing, the band follows the cursor', R => {
  const ctx = recordingCtx();
  R.drawCutPreview2D(ctx, toS, previewEnv({ snapPt: { x: 10, z: 0 } }));
  expect('a dashed band', calls(ctx, 'setLineDash').some(a => JSON.stringify(a[0]) === '[8,5]'), true);
  expect('reaching the cursor', calls(ctx, 'lineTo')[0][0], 500.5);
});

suite('drawCutPreview2D', 'once placed, it holds the committed end instead of the cursor', R => {
  const ctx = recordingCtx();
  R.drawCutPreview2D(ctx, toS, previewEnv({
    phase: 'choosing', cutEnd: { x: 6, z: 0 }, snapPt: { x: 99, z: 0 },
  }));
  expect('the band ends at the committed point, not the cursor', calls(ctx, 'lineTo')[0][0], 460.5);
});

suite('drawCutPreview2D', 'choosing offers one bubble per side, and the cursor side glows', R => {
  const ctx = recordingCtx();
  R.drawCutPreview2D(ctx, toS, previewEnv({
    phase: 'choosing', cutEnd: { x: 10, z: 0 },
    dirLeft: { x: 0, z: -1 }, dirRight: { x: 0, z: 1 }, hoverSide: 'left',
  }));
  expect('two choice bubbles', count(ctx, 'arc'), 2);
  const inks = sets(ctx, 'strokeStyle');
  expect('the hovered side is hot', inks.includes('#ff3366'), true);
  expect('the other is not', inks.includes('#994466'), true);
});

suite('drawCutPreview2D', 'no directions offered means no bubbles, just the band', R => {
  const ctx = recordingCtx();
  R.drawCutPreview2D(ctx, toS, previewEnv({ phase: 'choosing', cutEnd: { x: 10, z: 0 } }));
  expect('no bubbles', count(ctx, 'arc'), 0);
  expect('but the band is drawn', count(ctx, 'stroke') >= 1, true);
});

// ─── Running ──────────────────────────────────────────────────────────────
let current = null;
function expect(label, got, want) {
  current.ran += 1;
  const ok = Object.is(got, want) || (typeof got === 'object' && got === want);
  if (!ok) {
    current.failed += 1;
    current.messages.push(`       ${label}\n         got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}

// ── drawOpening2D: the hole, its jambs, and the two colours ──────────────
//
// Lifted out of MODEL.dc.html on 18 Sep so MODEL.html, the cut views and
// LAYOUT could stop wanting their own copy of a window. The geometry is the
// CALLER'S -- geometry-2d.js resolves it and hands it in, the way drawColumn2D
// takes its footing -- so the fixture below is a plain 4 ft opening in a 6"
// wall, written out rather than computed. A harness that derived it would be
// checking the arithmetic twice and the painter not at all.
//
// SENTINELS, for the reason the beam and column suites give: the old page's
// #fafafa gap and #1d1f20 ink are the literals this painter carried, and both
// are wrong on a night ground -- a near-white hole punched through a dark
// wall. A check that accepted them would be blessing the bug it was moved to
// fix, so the assertions demand the env's colours AND deny the literals.
const SENTINEL_GAP = '#00ff88';
const SENTINEL_OPENING_INK = '#ff6600';
const SENTINEL_SELECT = '#8800ff';
const openEnv = over => ({
  openingColor: SENTINEL_OPENING_INK, openingGapColor: SENTINEL_GAP,
  selectColor: SENTINEL_SELECT, isPrinting: false, ...over,
});
const pz = (x, z) => ({ x, y: 0, z });
const OPENING_GEO = {
  corners: [pz(-2, -0.25), pz(2, -0.25), pz(2, 0.25), pz(-2, 0.25)],
  jambs: [[pz(-2, -0.25), pz(-2, 0.25)], [pz(2, -0.25), pz(2, 0.25)]],
  glazing: [pz(-2, 0), pz(2, 0)],
  center: pz(0, 0),
};
const WINDOW = { id: 'f1', type: 'window', wallId: 'w1' };
const DOOR = { id: 'f2', type: 'door', wallId: 'w1' };

suite('drawOpening2D', 'an opening with no geometry paints nothing', R => {
  const ctx = recordingCtx();
  R.drawOpening2D(ctx, toS, WINDOW, {}, openEnv());
  expect('nothing is drawn without the caller-s answer', painted(ctx), false);
});

suite('drawOpening2D', 'the hole is filled in the skin-s paper, not the old literal', R => {
  const ctx = recordingCtx();
  R.drawOpening2D(ctx, toS, WINDOW, { geometry: OPENING_GEO }, openEnv());
  expect('filled in the colour the page supplied',
    sets(ctx, 'fillStyle').includes(SENTINEL_GAP), true);
  expect('and no #fafafa survives -- that is the OLD page-s clear colour, and '
    + 'a bright hole in a dark wall on this one',
    sets(ctx, 'fillStyle').map(String).some(v => v.toLowerCase().includes('fafafa')), false);
});

suite('drawOpening2D', 'the jambs are drawn in the skin-s ink, not the old literal', R => {
  const ctx = recordingCtx();
  R.drawOpening2D(ctx, toS, WINDOW, { geometry: OPENING_GEO }, openEnv());
  expect('stroked in the colour the page supplied',
    sets(ctx, 'strokeStyle').includes(SENTINEL_OPENING_INK), true);
  expect('and no #1d1f20 survives',
    sets(ctx, 'strokeStyle').map(String).some(v => v.toLowerCase().includes('1d1f20')), false);
  // A HOLE WITH NO EDGES IS A GAP IN THE WALL. The jambs are what say the wall
  // carries on past the opening, and they are two strokes the fill does not
  // make on its own.
  expect('both jambs were stroked', calls(ctx, 'stroke').length >= 2, true);
});

suite('drawOpening2D', 'a window draws its double-glazed unit and no swing', R => {
  const ctx = recordingCtx();
  R.drawOpening2D(ctx, toS, WINDOW, { geometry: OPENING_GEO }, openEnv());
  // The two panes and the two frame blocks are strokes beyond the jambs; the
  // swing is an arc, and a window has none.
  expect('a window has no door swing',
    calls(ctx, 'arc').some(args => args[3] !== 0 || args[4] !== Math.PI * 2), false);
  expect('and it draws more than its two jambs',
    calls(ctx, 'stroke').length > 2, true);
});

suite('drawOpening2D', 'a door draws a leaf and a quarter swing', R => {
  const ctx = recordingCtx();
  R.drawOpening2D(ctx, toS, DOOR, { geometry: OPENING_GEO }, openEnv());
  // THE SWING IS AN ARC THAT IS NOT THE CENTRE DOT. The dot is a full circle
  // (0 to 2pi); the swing is the partial one, which is the whole point of it.
  const swings = calls(ctx, 'arc')
    .filter(args => !(args[3] === 0 && args[4] === Math.PI * 2));
  expect('the swing arc is drawn', swings.length, 1);
  expect('and it sweeps less than a full turn',
    Math.abs(swings[0][4] - swings[0][3]) < Math.PI * 2, true);
});

suite('drawOpening2D', 'a garage door gets no leaf and no swing', R => {
  const ctx = recordingCtx();
  R.drawOpening2D(ctx, toS, { ...DOOR, garage: true },
    { geometry: OPENING_GEO }, openEnv());
  // A 16 ft overhead door has no hinge to swing off, and drawing one would put
  // a quarter circle the size of the garage across the plan.
  const swings = calls(ctx, 'arc')
    .filter(args => !(args[3] === 0 && args[4] === Math.PI * 2));
  expect('no swing on an overhead door', swings.length, 0);
});

suite('drawOpening2D', 'the centre grab dot is desk furniture and does not print', R => {
  const on = recordingCtx();
  R.drawOpening2D(on, toS, WINDOW, { geometry: OPENING_GEO }, openEnv());
  const off = recordingCtx();
  R.drawOpening2D(off, toS, WINDOW, { geometry: OPENING_GEO },
    openEnv({ isPrinting: true }));
  const dots = ctx => calls(ctx, 'arc')
    .filter(args => args[3] === 0 && args[4] === Math.PI * 2).length;
  expect('on screen the drafter gets something to grab', dots(on), 1);
  expect('on paper he does not', dots(off), 0);
});

suite('drawOpening2D', 'a selected opening is outlined in the select colour', R => {
  const plain = recordingCtx();
  R.drawOpening2D(plain, toS, WINDOW, { geometry: OPENING_GEO }, openEnv());
  const picked = recordingCtx();
  R.drawOpening2D(picked, toS, WINDOW,
    { geometry: OPENING_GEO, selected: true }, openEnv());
  expect('unselected, the select colour is nowhere',
    sets(plain, 'strokeStyle').includes(SENTINEL_SELECT), false);
  expect('selected, the outline wears it',
    sets(picked, 'strokeStyle').includes(SENTINEL_SELECT), true);
});

function runAll(R) {
  const results = [];
  for (const s of SUITES) {
    current = { ran: 0, failed: 0, messages: [] };
    let threw = null;
    try { s.fn(R); } catch (e) { threw = e; }
    results.push({ ...s, ...current, threw });
  }
  return results;
}

function report(results) {
  let ran = 0, failed = 0;
  let painter = null;
  for (const r of results) {
    if (r.painter !== painter) { painter = r.painter; console.log(`\n${painter}`); }
    ran += r.ran;
    const bad = r.failed || r.threw;
    failed += r.failed + (r.threw ? 1 : 0);
    console.log(`  ${bad ? 'FAIL' : 'ok  '}  ${r.name}`);
    r.messages.forEach(m => console.log(m));
    if (r.threw) console.log(`       threw ${r.threw.constructor.name}: ${r.threw.message}`);
  }
  console.log(`\n${ran - failed}/${ran} assertions passed across ${results.length} checks`);
  return failed;
}

// The mutation table. One column that matters: does anything notice?
function coverage() {
  const painters = [...new Set(SUITES.map(s => s.painter))];
  const all = Object.keys(load()).sort();
  console.log('painter                  checks  no-op noticed by');
  console.log('─'.repeat(72));
  for (const name of all) {
    const mine = SUITES.filter(s => s.painter === name);
    let verdict;
    let survivors = [];
    if (!mine.length) {
      verdict = 'NOTHING — no checks here';
    } else {
      // Counted over every suite, not just this painter's own: a no-op also
      // breaks the checks of a painter that calls it, and that is real
      // coverage. drawNoteScreen2D is caught by drawStairNotes2D this way.
      const caught = runAll(load(noop(name))).filter(r => r.failed || r.threw);
      const own = caught.filter(r => r.painter === name).length;
      const viaCallers = caught.length - own;
      verdict = caught.length
        ? `${own}/${mine.length} own${viaCallers ? `, +${viaCallers} via callers` : ''}`
        : 'NOTHING — its own checks pass without it';
      // NAME the survivors, don't just count them. "8/11 own" is a number
      // nobody can act on: it says three checks pass without the painter but
      // not which three, so the first thing any reader does is recompute by
      // hand what this loop already knew and threw away. Some survivors are
      // fine -- a refusal check SHOULD pass when nothing is drawn -- and the
      // only way to tell those from a real gap is to read their names.
      const caughtOwn = new Set(caught.filter(r => r.painter === name).map(r => r.name));
      survivors = mine.filter(s => !caughtOwn.has(s.name)).map(s => s.name);
    }
    console.log(`${name.padEnd(24)} ${String(mine.length).padStart(6)}  ${verdict}`);
    for (const s of survivors) console.log(`${' '.repeat(34)}· ${s}`);
  }
  console.log('\nbranch mutations');
  console.log('─'.repeat(72));
  let missed = 0;
  // STRUCTURE'S FOUR. Each breaks one half of a pair that a reader cannot tell
  // apart from the outside: the two beam modes, and the two column footings.
  // Since 19 Nov 2026 the LINE is the same for both (dash-dot); the mode is
  // the span tag's to say, so the mutation is a span that says FLUSH always.
  const beamModeIgnored = src => src.replace(
    "const text = span.mode === 'dropped' ? 'DROPPED' : 'FLUSH';",
    "const text = 'FLUSH';");
  const dropBeamEnvColour = src => src.replace(
    /ctx\.strokeStyle = env\.beamColor;/, "ctx.strokeStyle = '#7a4a21';");
  // The three rules of labelAlongLine2D, deleted one at a time: flat text,
  // upside-down text, and text lying on the line it names.
  const labelNotTurned = src => src.replace(
    'ctx.rotate(textAngle);\n    if (background) {',
    'if (background) {');
  const labelNotFlipped = src => src.replace(
    'while (textAngle >= Math.PI / 2) textAngle -= Math.PI;\n    while (textAngle < -Math.PI / 2) textAngle += Math.PI;',
    '');
  const labelNotOffset = src => src.replace(
    "ctx.fillText(text, 0, -offset);", 'ctx.fillText(text, 0, 0);');
  const columnShapeIgnored = src => src.replace(
    'if (round) ctx.arc(c.x, c.y, half, 0, Math.PI * 2);\n      else ctx.rect(c.x - half, c.y - half, half * 2, half * 2);',
    'ctx.rect(c.x - half, c.y - half, half * 2, half * 2);');
  // EVERY COPY, and the `g` is the point. `ctx.strokeStyle = env.columnColor;`
  // occurs TWICE in render-2d.js -- once in drawColumn2D and once in the group
  // outline below it -- so a first-match replace gated the one this label names
  // only by line order, and left the other saying nothing. Both lines are the
  // same rule (the column ink comes off the skin, not a literal), so both move.
  // mutant-anchors-harness.js found this the day it learned to read this table.
  const dropColumnEnvColour = src => src.replace(
    /ctx\.strokeStyle = env\.columnColor;/g, "ctx.strokeStyle = '#1d1f20';");

  // THE DIVIDE MARKS, wrong in each of the two ways they can be: drawn on
  // every page (a sheet carries them to print), and never drawn at all.
  const ticksEverywhere = src => src.replace(
    'if (env && env.divideTicks === true) {', 'if (env) {');
  const ticksNowhere = src => src.replace(
    'if (env && env.divideTicks === true) {', 'if (false) {');
  const BRANCH_MUTATIONS = [
    ['a TYP. detail\'s title gets (TYP.) on its end again',
      c => c.replace("    ctx.fillText(name, left, cy - 0.03 * inchPx);",
        "    ctx.fillText(`${name}${card?.kind === 'typ' ? ' (TYP.)' : ''}`, left, cy - 0.03 * inchPx);")],
    ['drawDimension2D draws the divide marks on every page', ticksEverywhere],
    ['drawDimension2D never draws the divide marks', ticksNowhere],
    ['drawDimension2D never shrinks a figure too big for its run', neverShrinkTheFigure],
    ['drawDimension2D shrinks every figure, room or not', alwaysShrinkTheFigure],
    // The step outboard, wrong in each of the two ways it can be wrong: not
    // taken at all (back on the line, which is the sheet he photographed),
    // and taken toward the house instead of away from it. The second is the
    // one no screenshot of a single wall would catch.
    // THE BEAM BELOW, wrong in each of the two ways it can be: drawn at full
    // weight (so it reads as a beam in this floor) and not saying what it is.
    // ANCHORED PAST THE LINE ITSELF, because `if (below)` reads the same in
    // drawBeam2D and in drawColumn2D and a bare match takes whichever comes
    // first. mutant-anchors-harness called this ambiguous the moment it was
    // written, which is the job it is there to do.
    ['drawBeam2D draws a beam below at full weight',
      src => src.replace('    if (below) ctx.globalAlpha = 0.45;\n    if (above)',
        '    if (above)')],
    ['beamSpanRuns runs on past a column again',
      src => src.replace('        const column = run && (', '        const column = false && (')],
    ['drawBeamSpanTags2D tags every span again',
      src => src.replace('    const list = beamSpanRuns(spans);\n', '    const list = Array.isArray(spans) ? spans : [];\n')],
    ['drawBeam2D says BELOW again under a floor layout',
      src => src.replace("        named + (above ? ' ABOVE' : ''),", "        named + (below ? ' BELOW' : above ? ' ABOVE' : ''),")],
    // THE OVERHEAD CONVENTION (Movie, 16 Oct): the beam over this plan, wrong
    // in each of the four ways it can be -- full weight, solid, full width,
    // and not saying it is above; and the uppers wrong in theirs -- as deep as
    // the base, solid, full weight, and hung over a tub.
    ['drawBeam2D draws a beam above at full weight',
      src => src.replace('    if (above) ctx.globalAlpha = OVERHEAD_ALPHA;\n', '')],
    ['drawBeam2D draws a beam above solid',
      src => src.replace('ctx.setLineDash(above ? [...OVERHEAD_DASH_DOT] : ', 'ctx.setLineDash(false ? [...OVERHEAD_DASH_DOT] : ')],
    ['drawBeam2D draws a beam above thin again',
      src => src.replace('ctx.lineWidth = above ? BEAM_ABOVE_WIDTH : BEAM_WIDTH;', 'ctx.lineWidth = above ? 1.5 : BEAM_WIDTH;')],
    ['drawBeam2D does not say a beam above is above',
      src => src.replace("above ? ' ABOVE' : ''", "''")],
    ['drawUpperCabinets2D draws the uppers as deep as the base',
      src => src.replace('const depth = Math.min(upperDepthFt(fixture), Math.abs(geo.frontOff - geo.backOff));',
        'const depth = Math.abs(geo.frontOff - geo.backOff);')],
    ['drawUpperCabinets2D draws the uppers solid',
      src => src.replace('    ctx.setLineDash([...OVERHEAD_DASH]);\n    ctx.beginPath();', '    ctx.beginPath();')],
    ['drawUpperCabinets2D draws the uppers at full weight',
      src => src.replace('    ctx.globalAlpha *= OVERHEAD_ALPHA;\n    ctx.setLineDash([...OVERHEAD_DASH]);',
        '    ctx.setLineDash([...OVERHEAD_DASH]);')],
    ['drawUpperCabinets2D hangs uppers over a tub',
      src => src.replace('if (!geo || geo.tub) return;', 'if (!geo) return;')],
    // THE OVERHEAD LINES, wrong in each of the three ways: solid, full
    // weight, and closed into a loop.
    ['drawOverheadLines2D draws the overhead lines solid',
      src => src.replace('    ctx.setLineDash([...OVERHEAD_DASH]);\n    ctx.globalAlpha *= OVERHEAD_ALPHA;', '    ctx.globalAlpha *= OVERHEAD_ALPHA;')],
    ['drawOverheadLines2D draws the overhead lines at full weight',
      src => src.replace('    ctx.globalAlpha *= OVERHEAD_ALPHA;\n    ctx.beginPath();\n    list.forEach(seg => {', '    ctx.beginPath();\n    list.forEach(seg => {')],
    ['drawOverheadLines2D closes the overhead lines into a loop',
      src => src.replace('      ctx.lineTo(b.x, b.y);\n    });\n    ctx.stroke();', '      ctx.lineTo(b.x, b.y);\n    });\n    ctx.closePath();\n    ctx.stroke();')],
    // THE DOOR BUCKS (Movie, 16 Oct).
    ['drawDoorBucks2D leaves the hatch under the buck',
      src => src.replace("      if (env.paperColor) { ctx.fillStyle = env.paperColor; ctx.fill(); }\n", '')],
    ['drawDoorBucks2D pours no slab through the buck',
      src => src.replace("      if (env.slabFill) { ctx.fillStyle = env.slabFill; ctx.fill(); }\n", '')],
    ['drawDoorBucks2D draws the inside face at full weight',
      src => src.replace("      ctx.globalAlpha *= Number.isFinite(env.belowAlpha) ? env.belowAlpha : 0.4;\n", '')],
    ['drawDoorBucks2D lightens the outside face instead',
      src => src.replace("      const insideIsEnd = buck.insideFace !== 'start';", "      const insideIsEnd = buck.insideFace === 'start';")],
    ['drawDoorBucks2D draws no ends',
      src => src.replace("      line(c[0], c[3]);\n      line(c[1], c[2]);\n", '')],
    // WHICH FLOOR IS LOOKING AT THE STAIR (Movie, 16 Oct).
    ['drawStairs2D reads the stair landing here as going DN',
      src => src.replace("      const up = role === 'lands';", '      const up = false;')],
    ['drawStairs2D tags the stair under this floor',
      src => src.replace("      if (role === 'below') { ctx.restore(); return; }\n", '')],
    ['drawStairs2D draws the stair under this floor at full weight',
      src => src.replace("      if (role === 'below') ctx.globalAlpha *= STAIR_BELOW_ALPHA;\n", '')],
    // JUST THE WORD (jb, 25 Nov 2026), on the floor (jb, 21 Dec 2026): DN
    // half a tread back from the top nosing, UP half a tread past the foot,
    // and the walk line stopping short of the width figures beside them.
    ['drawStairs2D puts the UP at the top of the flight like the DN',
      src => src.replace('        const along = up ? run.lenFt + step / 2 : -step / 2;',
        '        const along = -step / 2;')],
    ['drawStairs2D puts the DN back on the stair, in tread 1',
      src => src.replace('        const along = up ? run.lenFt + step / 2 : -step / 2;',
        '        const along = up ? run.lenFt + step / 2 : step / 2;')],
    ['drawStairs2D puts the UP back in the last tread',
      src => src.replace('        const along = up ? run.lenFt + step / 2 : -step / 2;',
        '        const along = up ? run.lenFt - step / 2 : -step / 2;')],
    ['drawStairs2D cuts the walk back two treads',
      src => src.replace('          clearPx: step * pxPerFt,', '          clearPx: 2 * step * pxPerFt,')],
    ['drawStairWidthMarks2D puts the foot figure in the tread above the last',
      src => src.replace('        if (hasTread(foot)) mark(foot, foot.lenFt - step, foot.lenFt, footLeg, false);',
        '        if (hasTread(foot)) mark(foot, foot.lenFt - 2 * step, foot.lenFt - step, footLeg, false);')],
    ['drawStairs2D runs the walk line through the word',
      src => src.replace('      if (showTag) walk = trimWalkEnd2D(walk, up, tag.clearPx);\n', '')],
    ['drawStairs2D writes the riser count back on the plan',
      src => src.replace("labelAlongLine2D(ctx, tag.a, tag.b, up ? 'UP' : 'DN', { font, offset: 0 });",
        "labelAlongLine2D(ctx, tag.a, tag.b, `${up ? 'UP' : 'DN'} — ${layout.risers}R`, { font, offset: 0 });")],
    ['drawStairs2D turns the arrow round for its own floor too',
      src => src.replace("      const wa = up ? walk[1] : walk[walk.length - 2];", '      const wa = walk[1];')
        .replace("      const wb = up ? walk[0] : walk[walk.length - 1];", '      const wb = walk[0];')],
    // ONE JOIST CALLOUT (jb, 25 Nov 2026).
    ['drawJoistCallout2D puts the words below when asked for above',
      src => src.replace("      const below = callout.side === 'below';\n      const px", "      const below = callout.side !== 'below';\n      const px")],
    ['drawJoistCallout2D fills its heads',
      src => src.replace("      ctx.lineTo(tip.x + size * Math.cos(dir + Math.PI + JOIST_ARROW_SPREAD), tip.y + size * Math.sin(dir + Math.PI + JOIST_ARROW_SPREAD));\n      ctx.stroke();",
        "      ctx.lineTo(tip.x + size * Math.cos(dir + Math.PI + JOIST_ARROW_SPREAD), tip.y + size * Math.sin(dir + Math.PI + JOIST_ARROW_SPREAD));\n      ctx.fill();")],
    ['joistCalloutAt takes any press',
      src => src.replace('      if (d <= tol && d < bestD) { bestD = d; best = hit; }', '      if (d < bestD) { bestD = d; best = hit; }')],
    // THE JOIST CALLOUT (Movie, 16 Oct).
    ['drawJoistSpans2D draws the span with no arrowheads',
      src => src.replace('      arrow(a, angle + Math.PI);\n      arrow(b, angle);\n', '')],
    ['drawJoistSpans2D prints the label',
      src => src.replace('      if (callout.label && !env.isPrinting) {', '      if (callout.label) {')],
    ['drawJoistSpans2D draws an upright bay level',
      src => src.replace("      const p1 = callout.axis === 'x' ? { x: bay.from, z: bay.at } : { x: bay.at, z: bay.from };",
        "      const p1 = callout.axis === 'x' ? { x: bay.at, z: bay.from } : { x: bay.from, z: bay.at };")],
    ['drawJoistSpans2D labels one bay only',
      src => src.replace('        labelAlongLine2D(ctx, a, b, callout.label, { font: env.labelFont, color: colour, offset: 5 });',
        '        if (bay === callout.bays[0]) labelAlongLine2D(ctx, a, b, callout.label, { font: env.labelFont, color: colour, offset: 5 });')],
    // THE TAG OPPOSITE THE STRING (Movie, 16 Oct).
    ['beamTagSides never moves the tag off its old side',
      src => src.replace('const side = stringSide === 0 ? -1 : (stringSide > 0 ? -1 : 1);', 'const side = -1;')],
    ['beamTagSides puts the tag on the SAME side as the string',
      src => src.replace('const side = stringSide === 0 ? -1 : (stringSide > 0 ? -1 : 1);',
        'const side = stringSide === 0 ? -1 : (stringSide > 0 ? 1 : -1);')],
    ['beamTagSides tags every piece of a line',
      src => src.replace('sides.set(piece.beam.id, piece === longest ? side : 0)', 'sides.set(piece.beam.id, side)')],
    ['beamTagSides takes any dimension row for the string',
      src => src.replace("(dim.layer || null) === layer", 'true')],
    ['beamTagSides takes a row anywhere on the floor for this beam\'s string',
      src => src.replace('if (Math.abs(off) <= ON_LINE_FT || Math.abs(off) > nearFt) return;', '')],
    ['drawBeam2D draws a +across tag on the old side',
      src => src.replace("offset: flip ? -gap : gap,", 'offset: gap,')],
    ['drawBeam2D holds the name 5px off the line whatever the zoom',
      src => src.replace('const gap = 5 * inkOf(env);', 'const gap = 5;')],
    ['drawBeamSpanTags2D holds its tag 5px off the line whatever the zoom',
      src => src.replace('const offset = (flip ? 5 : -5) * k;', 'const offset = flip ? 5 : -5;')],
    ['drawBeamSpanTags2D keeps a 9px click box under zoomed letters',
      src => src.replace('const fontPx = 9 * k;', 'const fontPx = 9;')],
    ['drawBeam2D hangs a +across tag from its bottom, across the line',
      src => src.replace("baseline: flip ? 'top' : 'bottom'", "baseline: 'bottom'")],
    ['drawBeam2D tags a piece told to say nothing',
      src => src.replace('const silent = tag === 0 || tag === false || tag === null;', 'const silent = false;')],
    ['drawColumn2D draws a post below at full weight',
      src => src.replace('    if (below) ctx.globalAlpha = 0.45;\n    if (!centreOnly && cap) {',
        '    if (!centreOnly && cap) {')],
    ['drawDimension2D leaves the stepped-down figure on its line',
      src => src.replace('let push = tight ? 10 * k * t : 0;', 'let push = 0;')],
    ['drawDimension2D steps the tight figure toward the house',
      src => src.replace('let push = tight ? 10 * k * t : 0;', 'let push = tight ? -10 * k * t : 0;')],
    ['drawDimension2D leaves an overflowing figure on the stepped-down row past a neighbour',
      src => src.replace('if (overflows && hits(plateAt(push))) {', 'if (false) {')],
    ['drawDimension2D stands every overflowing figure a row out, neighbour or none',
      src => src.replace('if (overflows && hits(plateAt(push))) {', 'if (overflows) {')],
    ['strokeSegPath2D bulge branch', dropBulge],
    ['drawWallSeg2D mitre path', dropMitre],
    ['drawOrigin2D env colour', dropOriginEnvColour],
    ['drawOrigin2D colour fallback', dropOriginFallback],
    ['drawRoof2D ignores a roof\'s cuts', src => src.replace(
      '      .concat((Array.isArray(roof.cuts) ? roof.cuts : [])', '      .concat(([])')],
    ['drawRoof2D draws a ridge guide straight through a cut', src => src.replace(
      '(env.cutRoofSegment ? env.cutRoofSegment(seg, roof) : [seg])', '[seg]')],
    ['drawRoof2D ignores the skin and keeps the day brown', dropRoofEnvColour],
    ['drawRoof2D guides ignore the skin', dropRoofGuideEnvColour],
    ['drawRoof2D wash left on the old brown while the outline moves', unDeriveRoofWash],
    ['drawShape2D preview back on the hardcoded night green', unDeriveShapePreview],
    ['drawShape2D the outline strokes the dots instead of the shape', src => {
      const out = src.replace("      if (hatch && hatch.dots) { dotScreen(ctx, flatPoints, ink, shape.hatchScale); trace(); }\n", "      if (hatch && hatch.dots) { dotScreen(ctx, flatPoints, ink, shape.hatchScale); }\n");
      if (out === src) throw new Error('the dot pass moved');
      return out;
    }],
    ['drawShape2D SHOW AREA off still writes a flooring area\'s figure', src => {
      const out = src.replace("      const areaOn = shape.showArea === true || (!!shape.flooring && shape.showArea !== false);\n", "      const areaOn = shape.showArea === true || !!shape.flooring;\n");
      if (out === src) throw new Error('the areaOn rule moved');
      return out;
    }],
    ['drawFixture2D kind dispatch (constant painter)', constantFixture],
    ['drawWallSeg2D env colours', dropWallEnvColours],
    ['drawWallSeg2D colour fallbacks', dropWallColourFallback],
    ['drawWallSeg2D dots take the body colour', wallDotsTakeTheFill],
    ['drawBeamSpanTags2D dropped and flush say the same', beamModeIgnored],
    ['drawBeam2D back on the old page brown', dropBeamEnvColour],
    ['labelAlongLine2D rotation (labels flat across the line again)', labelNotTurned],
    ['labelAlongLine2D read-direction flip (labels upside down)', labelNotFlipped],
    ['labelAlongLine2D perpendicular offset (label on the line)', labelNotOffset],
    ['drawColumn2D pile and telepost draw the same', columnShapeIgnored],
    ['drawColumn2D back on the old page ink', dropColumnEnvColour],
    ['drawFixture2D toilet back in its box', src => src.replace(
      "if (kind !== 'toilet' && !PEDESTAL_KINDS.includes(kind) && !joined && !window.DraftFixtureGeometry?.isBuiltIn?.(fixture)) {\n",
      "if (!PEDESTAL_KINDS.includes(kind) && !joined && !window.DraftFixtureGeometry?.isBuiltIn?.(fixture)) {\n")],
    ['drawFixture2D tub drain always at the start', src => src.replace(
      'const along = faucetAtStart ? (x => a1 - x * perIn) : (x => a0 + x * perIn);', 'const along = x => a0 + x * perIn;')],
    ['wetRoomLoops any fixture makes a wet room', src => src.replace(
      'const wet = (fixtures || []).filter(fx => WET_FIXTURE_KINDS.includes(fx.kind));', 'const wet = (fixtures || []);')],
    ['wetRoomLoops takes the biggest room, not the smallest', src => src.replace(
      'loop.area < best.area', 'loop.area > best.area')],
    ['drawPonyWall2D never turns blue', src => src.replace(
      'ctx.strokeStyle = piece.blue ? blue : grey;', 'ctx.strokeStyle = grey;')],
    ['drawCounters2D keeps every edge, joints and all', src => src.replace(
      'if (covered({ x: m.x + nx, z: m.z + nz }) !== covered({ x: m.x - nx, z: m.z - nz })) {', 'if (true) {')],
    ['snapCounterOffset never snaps', src => src.replace(
      'if (d < gap && !overlaps(at)) { best = at; gap = d; }', 'if (false) { best = at; gap = d; }')],
    ['snapCounterOffset slides into a neighbour', src => src.replace(
      'if (d < gap && !overlaps(at)) {', 'if (d < gap) {')],
    ['snapCounterOffset snaps across the wall', src => src.replace(
      '&& sameHost(o, piece) && (o.side === -1 ? -1 : 1) === side && sameStandoff(o, piece));', '&& sameHost(o, piece) && sameStandoff(o, piece));')],
    ['drawUnderlays2D a DXF ignores its switched-off layers', src => src.replace(
      'if (hidden.has(p.layer) || !onScreen(p.box)) return;', 'if (!onScreen(p.box)) return;')],
    ['drawUnderlays2D a DXF colour 7 in a fixed grey', src => src.replace(
      "const ink = env.dxfInk || '#888888';", "const ink = '#888888';")],
    ['drawUnderlays2D a DXF always in inches', src => src.replace(
      'const unitFt = DXF_UNIT_FT[underlay.dxfUnits] || DXF_UNIT_FT.in;', 'const unitFt = DXF_UNIT_FT.in;')],
    ['drawFixture2D counter joints never melded', src => src.replace(
      'if (Math.abs(g.alongEnd - a0) < JOINT_FT) start = true;', 'if (false) start = true;')],
    ['drawFixture2D a joint end drawn at full weight', src => src.replace(
      'if (how) { ctx.lineWidth = 0.5; ctx.globalAlpha *= 0.45; }', 'if (false) { ctx.lineWidth = 0.5; }')],
    // jb, 2 Dec 2026: joints under one top dotted.
    ['drawFixture2D vanity joints drawn solid again', src => src.replace(
      "if (how === 'under') { underCounter(", "if (false) { underCounter(")],
    ['drawFixture2D melded joints drawn light again', src => src.replace(
      'if (dotted.length) underCounter(() => trace(dotted));', '')],
    ['drawFixture2D a stove counts as under the top', src => src.replace(
      "'vanity', 'vanitydrawers']);", "'vanity', 'vanitydrawers', 'stove']);")],
    ['drawFixture2D joints across both faces of a wall', src => src.replace(
      "if (!sameHost(other, fixture) || (other.side === -1 ? -1 : 1) !== (fixture.side === -1 ? -1 : 1)) return;",
      'if (!sameHost(other, fixture)) return;')],
    ['squareSideOf takes the single longest edge again', src => src.replace(
      'const vote = sides.reduce((sum, other) => sum + (apart(side.a, other.a) <= SQUARE_TOL ? other.len : 0), 0);',
      'const vote = side.len;')],
    ['drawWetFloors2D joints from the centreline', src => src.replace(
      'const uStart = halfOf(prev, o)', 'const uStart = 0 * halfOf(prev, o)')],
    // THE ROOM SHAPE (Movie, 23 Oct): a bare one that reaches paper, boards
    // with joints across them, the area line deaf to its switch, and the
    // edge stroked on the joints' path instead of the loop's.
    ['drawRoomShape2D a bare shape prints', src => src.replace(
      'if (!finish && env.isPrinting) return;', 'if (false) return;')],
    ['drawRoomShape2D boards get joints across them too', src => src.replace(
      "if (finish === 'tile') {\n          for (let u", "if (true) {\n          for (let u")],
    ['roomTagLines the area line ignores its switch', src => src.replace(
      'tag.points.length < 3 || tag.areaShown === false) return', 'tag.points.length < 3) return')],
    ['roomTagLeader a tag inside its loop gets a leader too', src => src.replace(
      'if (pts.length < 3 || !tag.at || pointInLoop(tag.at, pts)) return null;', 'if (pts.length < 3 || !tag.at) return null;')],
    ['roomTagLeader the line starts at the text-s centre', src => src.replace(
      'return { from: { x: cx + vx * k, y: cy + vy * k }, to };', 'return { from: { x: cx, y: cy }, to };')],
    ['drawRoomShape2D the edge is stroked on the joints', src => src.replace(
      '      ctx.restore();\n      trace();\n      ctx.strokeStyle = atAlpha(colour, 0.8);', '      ctx.restore();\n      ctx.strokeStyle = atAlpha(colour, 0.8);')],
    // THE DOTTED LINE UNDER A HIGHER ROOF (Movie, 16 Oct), wrong both ways:
    // the hidden stretch stroked solid with the rest, and never dotted.
    ['drawRoof2D strokes what is under a higher roof solid', src => {
      const out = src.replace("      ...((hiddenOk && Array.isArray(hidden[index])) ? hidden[index] : []),\n", '');
      if (out === src) throw new Error('the hidden spans no longer join the omitted list -- the rule moved');
      return out;
    }],
    ['drawRoof2D never dots what is under a higher roof', src => {
      const out = src.replace('    if (hiddenOk) {\n      ctx.save();\n      ctx.setLineDash([3, 3]);', '    if (false) {\n      ctx.save();\n      ctx.setLineDash([3, 3]);');
      if (out === src) throw new Error('the dotted pass moved');
      return out;
    }],
    // THE FRIDGE'S REF AT ITS FRONT (Movie, 24 Oct), back in the middle.
    ['drawFixture2D says REF in the middle of the fridge again', src => {
      const out = src.replace("        if (name === 'REF') c = refMarkAt(ctx, P, a0, a1, cFront > cBack ? cFront - inset : cFront + inset, cBack, name, c).at;\n", '');
      if (out === src) throw new Error('the REF placement moved');
      return out;
    }],
    // THE WORD ALONG THE PIECE (jb, 4 Dec 2026), level again.
    ['drawFixture2D writes the appliance letter level again', src => {
      const out = src.replace('    ctx.rotate(angle);\n    ctx.fillText(text, 0, 0);', '    ctx.fillText(text, 0, 0);');
      if (out === src) throw new Error('the turn moved');
      return out;
    }],
  ];
  BRANCH_MUTATIONS.forEach(([label, mutate]) => {
    const caught = runAll(load(mutate)).filter(r => r.failed || r.threw);
    if (!caught.length) missed += 1;
    console.log(`${(label + ' deleted').padEnd(56)} ${caught.length ? `caught by ${caught.length} check(s)` : 'NOTHING NOTICED'}`);
  });
  // SAY the all-caught state, don't leave it to be inferred. Every row here
  // reads "caught by N check(s)" when things are well, so a healthy run is
  // signalled only by the ABSENCE of the word NOTHING -- the reader has to
  // scan for something that is not there, and a row quietly dropped from the
  // list above looks exactly like a row that passed. The other two harnesses
  // print their total; this one did not. Same shape as the checks this file
  // exists to catch, one level up in the reporting. (Skipper's catch.)
  console.log(`\n${BRANCH_MUTATIONS.length - missed}/${BRANCH_MUTATIONS.length} branch mutations caught`);
  // This one GATES, it does not merely report. Skipper caught that the line
  // printed "16/17 -- MISSING: drawGrid2D" and still exited 0: the mutation
  // count drove the status and the painter count did not. A warning that
  // cannot fail is the thing this whole file exists to catch -- it would have
  // scrolled past in a log and the run would have stayed green.
  //
  // `all` is every export, not a curated list, and that is deliberate: the
  // module's convention is that helpers stay at module scope (cutSnap,
  // cutDashedSeg and cutChoiceMark are not exported for exactly this reason).
  // So an export with no checks is either a painter nobody tested or a
  // convention being broken, and both are worth stopping for.
  //
  // Note this gates --coverage only. CI should run the PLAIN mode, which is
  // unaffected, so adding a painter before its checks does not block anyone
  // mid-work; only a run that explicitly asks "is the coverage complete?"
  // gets a non-zero answer, which is the honest reply to that question.
  const unchecked = all.filter(name => !SUITES.some(s => s.painter === name));
  console.log(`${all.length - unchecked.length}/${all.length} painters have checks`
    + (unchecked.length ? ` -- MISSING: ${unchecked.join(', ')}` : ''));
  return missed || unchecked.length ? 1 : 0;
}

if (MUTATION_MODE) {
  process.exit(coverage());
} else {
  process.exit(report(runAll(load())) ? 1 : 0);
}
