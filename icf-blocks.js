// ICF BLOCKS — the block an ICF wall is built of, and the height so many of
// them make.
//
// jb, 26 Dec 2026, on PROJECT: "add int sections for ICF where the user can
// enter block brand, block dimensions Height, widths" -- "then the user can
// put in how many blocks and we can offer 1/2 blocks".
//
// THE HEIGHT IS THE ONE STORED NUMBER. A count is never saved: it is read off
// the wall height every time, and typing one writes the height. So the count
// and the height cannot disagree, a drawing made before this file opens with
// its walls untouched, and every page that reads a wall height already reads
// the right one. Only the BLOCK is new in the file (`icfBlock`).
//
// NUDURA IS THE BLOCK UNTIL ANOTHER IS TYPED: 18" high, 8'-0" long, a 12"
// high short block (its Optimizer) and a 3" height adjuster (ICC-ES ESR-2092
// and a Canadian dealer's product page). Its foam and cores are the two ICF wall
// types in wall-types.js, so WIDTH is picked there, not typed here.
//
// Pure, reads nothing, loads before PROJECT's script.
if (!window.DraftIcfBlocks) {
(() => {
  const DEFAULT = Object.freeze({ brand: 'NUDURA', heightIn: 18, lengthIn: 96, shortIn: 12, adjusterIn: 3 });
  const EPS = 1 / 64;
  const within = (value, lo, hi, or) => {
    const n = value == null || value === '' ? NaN : Number(value);
    return Number.isFinite(n) && n >= lo && n <= hi ? n : or;
  };
  // The stored block, made whole. 0" is an answer for the short block and the
  // adjuster: a brand that has none.
  const block = raw => ({
    brand: String(raw?.brand ?? '').replace(/\s+/g, ' ').trim().slice(0, 40) || DEFAULT.brand,
    heightIn: within(raw?.heightIn, 6, 48, DEFAULT.heightIn),
    lengthIn: within(raw?.lengthIn, 12, 192, DEFAULT.lengthIn),
    shortIn: within(raw?.shortIn, 0, 24, DEFAULT.shortIn),
    adjusterIn: within(raw?.adjusterIn, 0, 12, DEFAULT.adjusterIn),
  });

  // COUNTED IN HALVES, because a half is the smallest piece counted: a
  // block ripped along its length, both halves used. No quarters -- "if they aren't
  // [readily available] we should leave them out" (jb, 26 Dec 2026).
  const words = halves => {
    const whole = Math.floor(halves / 2), half = halves % 2 ? '1/2' : '';
    return whole && half ? `${whole} ${half}` : half || String(whole);
  };
  const inchWords = inches => {
    const eighths = Math.round(inches * 8), whole = Math.floor(eighths / 8);
    let n = eighths % 8, d = 8;
    while (n && n % 2 === 0) { n /= 2; d /= 2; }
    return `${whole || !n ? whole : ''}${whole && n ? ' ' : ''}${n ? `${n}/${d}` : ''}"`;
  };

  // "3 1/2", "3.5", "3-1/2", "1/2", and any of them "+ 3"" of adjusters.
  // Anything finer than a half is not a count.
  const parse = text => {
    const match = /^~?\s*(\d+(?:\.\d+)?|\d+[\s-]+1\/2|1\/2)\s*(?:blocks?)?\s*(?:\+\s*(\d+(?:\.\d+)?)\s*(?:"|in)?)?\s*$/i
      .exec(String(text ?? '').trim());
    if (!match) return null;
    const blocks = match[1].split(/[\s-]+/).reduce((sum, part) => sum + (part === '1/2' ? 0.5 : Number(part)), 0);
    const halves = blocks * 2;
    return halves > 0 && Number.isInteger(halves) ? { halves, extraIn: Number(match[2] || 0) } : null;
  };
  const heightInOf = (count, raw) => count.halves / 2 * block(raw).heightIn + count.extraIn;

  // THE COUNT A HEIGHT MAKES. FULL BLOCKS FIRST, then full blocks with a
  // short block or adjusters, and a half only when none of those lands: "i don't like the
  // idea of cutting the height for ICF, the factory cut is nice and straight"
  // (jb, 26 Dec 2026). A height that is none of them gives the nearest half block
  // and says how far off it is.
  const countOf = (heightIn, raw) => {
    const b = block(raw), halfIn = b.heightIn / 2;
    const land = (extraIn, step) => {
      const halves = Math.round((heightIn - extraIn) / (halfIn * step)) * step;
      return halves > 0 && Math.abs(halves * halfIn + extraIn - heightIn) < EPS
        ? { halves, extraIn, offIn: 0 } : null;
    };
    const added = [b.shortIn, b.adjusterIn, 2 * b.adjusterIn,
      b.shortIn && b.adjusterIn ? b.shortIn + b.adjusterIn : 0].filter(inches => inches > 0);
    const plus = step => added.reduce((found, inches) => found || land(inches, step), null);
    const exact = land(0, 2) || plus(2) || land(0, 1) || plus(1);
    if (exact) return exact;
    const halves = Math.max(1, Math.round(heightIn / halfIn));
    return { halves, extraIn: 0, offIn: heightIn - halves * halfIn };
  };
  const say = count => `${count.offIn ? '~' : ''}${words(count.halves)}${
    count.extraIn ? ` + ${inchWords(count.extraIn)}` : ''}`;

  // WHAT THE ▾ OFFERS round a height: every count within two blocks, full
  // blocks first and the halves last.
  const picks = (heightIn, raw) => {
    const b = block(raw), mid = Math.round(heightIn / (b.heightIn / 2));
    const near = [];
    for (let halves = Math.max(1, mid - 4); halves <= mid + 4; halves += 1) near.push(halves);
    const group = (family, list, extraIn) => list.map(halves => {
      const count = { halves, extraIn, offIn: 0 };
      return { family, count, label: say(count), heightIn: heightInOf(count, b) };
    });
    const full = near.filter(halves => halves % 2 === 0);
    return [
      ...group('FULL BLOCKS', full, 0),
      ...(b.shortIn > 0 ? group(`WITH A ${inchWords(b.shortIn)} SHORT BLOCK`, full, b.shortIn) : []),
      ...(b.adjusterIn > 0 ? group(`WITH A ${inchWords(b.adjusterIn)} ADJUSTER`, full, b.adjusterIn) : []),
      ...group('1/2 BLOCKS', near.filter(halves => halves % 2), 0),
    ];
  };

  window.DraftIcfBlocks = Object.freeze({ DEFAULT, block, parse, heightInOf, countOf, say, picks, inchWords });
})();
}
