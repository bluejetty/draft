// TEXT: ROUGH / BARLOW -- the lettering on the whole drawing (jb, 20 Dec 2026:
// "can we make that barlow font available so i can change the text on the
// entire plan too").
//
// Every word the plan, the elevations and sections, the LAYOUT sheets and the
// title block draw is lettered in Barlow Condensed (600, the ROUGH hand), and
// that family is named in about eighty places. One pick for the whole file,
// `drawing.textStyle`, swaps it for plain Barlow -- the face the ARCHICAD
// dims use -- everywhere at once, rather than threading a choice through
// every painter:
//
//   ROUGH  (no key)  -- the old look; nothing is touched.
//   BARLOW           -- a canvas font naming Barlow Condensed is lettered in
//                       Barlow instead, one step lighter (Barlow has no 600:
//                       600 becomes 500, 700 stays bold).
//
// HOW: the canvas `font` setter is wrapped once. While the open drawing says
// BARLOW, a font string that names Barlow Condensed is rewritten before the
// canvas sees it; any other font (a PLAIN, SERIF or MONO note, DM Mono, a
// sign's own face) passes straight through. While it says ROUGH the setter
// is the browser's own, untouched. The PDF writer measures and records its
// fonts through a real canvas (pdf-canvas.js), so print and PDF follow with
// no change there; DXF text carries no family.
//
// Each page says which drawing it is painting (`use(drawing)`) at the top
// of its paint: MODEL's paint(), LAYOUT's _paintSheet. The app's own buttons
// and menus are HTML, not canvas, and keep their Barlow Condensed.
if (!window.DraftPlanFont) {
(() => {
  const CHOICES = Object.freeze([['rough', 'ROUGH'], ['barlow', 'BARLOW']]);
  const styleOf = drawing => (drawing && drawing.textStyle === 'barlow' ? 'barlow' : 'rough');
  let style = 'rough';

  // 'Barlow Condensed' (either quote, or none) as a font family.
  const CONDENSED = /(["']?)Barlow Condensed\1/i;
  const WEIGHT = /(^|\s)(normal|bold|bolder|lighter|[1-9]00)(?=\s)/i;
  const BARLOW_WEIGHT = { 100: '400', 200: '400', 300: '400', 400: '400', normal: '400', 500: '500', 600: '500', 700: '700', bold: '700', 800: '700', 900: '700', bolder: '700', lighter: '400' };
  const cache = new Map();
  function rewrite(css) {
    if (typeof css !== 'string' || !CONDENSED.test(css)) return css;
    let out = cache.get(css);
    if (out === undefined) {
      out = css.replace(CONDENSED, "'Barlow'");
      const m = WEIGHT.exec(out);
      if (m) out = out.replace(WEIGHT, `${m[1]}${BARLOW_WEIGHT[m[2].toLowerCase()] || '400'}`);
      if (cache.size > 2000) cache.clear();
      cache.set(css, out);
    }
    return out;
  }

  // The wrap, once, on the real canvas.
  const proto = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
  const native = proto && Object.getOwnPropertyDescriptor(proto, 'font');
  if (native && native.set && native.get) {
    Object.defineProperty(proto, 'font', {
      configurable: true,
      enumerable: native.enumerable,
      get() { return native.get.call(this); },
      set(v) { native.set.call(this, style === 'barlow' ? rewrite(v) : v); },
    });
  }

  window.DraftPlanFont = Object.freeze({
    CHOICES,
    styleOf,
    // The drawing about to be painted: its TEXT pick holds until the next.
    use(drawing) { style = styleOf(drawing); return style; },
    current: () => style,
    rewrite,
    // A paint that must keep the face it was laid out in (the SPECS sheets:
    // HTML set in Barlow Condensed, read back word by word onto a canvas --
    // lettered in wider Barlow the words ran into each other). Runs `fn`
    // with the setter untouched and puts the pick back after.
    asLaidOut(fn) {
      const keep = style;
      style = 'rough';
      try { return fn(); } finally { style = keep; }
    },
  });
})();
}
