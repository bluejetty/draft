// Length formatting and parsing shared by the Model Space.
// Everything here is pure — strings and numbers in, strings and numbers out:
// no state, no DOM, no THREE. The ARCHITECTURAL functions snap to the
// sixteenth-inch grid they print, so a parse → format round trip is stable.
//
// The metric side lives here too. It arrived late because the module was
// imperial-only and nothing had asked it for metres: a page wiring the
// dimension painter has to answer env.label, and that answer is
// units-dependent, so a formatter module that cannot print metres sends every
// caller back to the page it was extracted from.
if (!window.DraftFormatters) {
(() => {
  const SIXTEENTH_IN = 1 / 16;

  function _reduceFraction(n, d) {
    const gcd = (a, b) => b ? gcd(b, a % b) : a;
    const factor = gcd(n, d);
    return [n / factor, d / factor];
  }

  function formatArchitecturalInches(totalInches) {
    if (!Number.isFinite(totalInches)) return '';
    const sixteenths = Math.round(Math.abs(totalInches) / SIXTEENTH_IN);
    // A value that rounds to nothing has no sign: -0.01" is 0'-0", not
    // -0'-0" (audit 3.4).
    const negative = totalInches < 0 && sixteenths > 0;
    const wholeInches = Math.floor(sixteenths / 16);
    const numerator = sixteenths % 16;
    const feet = Math.floor(wholeInches / 12);
    const inches = wholeInches % 12;
    let result = `${negative ? '-' : ''}${feet}'-${inches}`;
    if (numerator) {
      const [n, d] = _reduceFraction(numerator, 16);
      result += ` ${n}/${d}`;
    }
    return result + '"';
  }

  // Inch-scale assembly values (joist depth, spacing, sheathing) read naturally
  // as plain inches: 11 7/8", 16", 3/4".
  function formatInchesOnly(totalInches) {
    if (!Number.isFinite(totalInches)) return '';
    const sixteenths = Math.round(Math.abs(totalInches) / SIXTEENTH_IN);
    // A value that rounds to nothing has no sign: -0.01" is 0'-0", not
    // -0'-0" (audit 3.4).
    const negative = totalInches < 0 && sixteenths > 0;
    const wholeInches = Math.floor(sixteenths / 16);
    const numerator = sixteenths % 16;
    let body = '';
    if (wholeInches || !numerator) body = String(wholeInches);
    if (numerator) {
      const [n, d] = _reduceFraction(numerator, 16);
      body += body ? ` ${n}/${d}` : `${n}/${d}`;
    }
    return `${negative ? '-' : ''}${body}"`;
  }

  // Metres, to the millimetre. A metric drawing's grid IS the millimetre
  // (board NEW-5), so three decimals is the whole precision of the system --
  // not a display choice that could be widened later without changing what
  // the drawing means.
  //
  // NO Number.isFinite GUARD, deliberately, and not an oversight. Its
  // neighbours above return '' for a non-finite input and consistency argued
  // for matching them -- but this function arrived by being MOVED out of
  // MODEL.dc.html, and a move that changes behaviour is not a move. The old
  // _metric printed 'NaN m'.
  //
  // The question is real and belongs to all three, not to this one: '' is
  // silent, and a dimension that prints nothing looks like a dimension that
  // is not there, while 'NaN m' tells a drafter something is wrong. Whether
  // it can happen at all is half-answered: drawing-format.js rejects
  // non-finite coordinates on load (num() at :14 returns null and the entity
  // lands in `skipped`), so a LOADED drawing cannot reach here with a NaN.
  // The live readouts during a drag are computed in memory and were not
  // traced. Half a proof is not the unreachability argument, so the loud
  // behaviour stays until someone rules on all three together.
  function formatMetres(feet) {
    return (feet * 0.3048).toFixed(3) + ' m';
  }

  function normalizeArchitecturalInches(totalInches) {
    return Math.round(totalInches / SIXTEENTH_IN) * SIXTEENTH_IN;
  }

  function architecturalLengthResult(inches) {
    return { ok: true, inches: normalizeArchitecturalInches(inches) };
  }

  function parseInchesComponent(value) {
    const text = String(value || '').trim()
      .replace(/(?:inches|inch|in)\.?$/i, '')
      .replace(/"$/g, '')
      .trim();
    if (!text) return { ok: true, inches: 0 };
    let match = text.match(/^(\d+(?:\.\d+)?)\s+(\d+)\s*\/\s*(\d+)$/);
    if (match) {
      const denominator = Number(match[3]);
      if (!denominator) return { ok: false, error: 'The fraction denominator cannot be zero.' };
      return { ok: true, inches: Number(match[1]) + Number(match[2]) / denominator };
    }
    match = text.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (match) {
      const denominator = Number(match[2]);
      if (!denominator) return { ok: false, error: 'The fraction denominator cannot be zero.' };
      return { ok: true, inches: Number(match[1]) / denominator };
    }
    if (/^\d+(?:\.\d+)?$/.test(text)) return { ok: true, inches: Number(text) };
    return { ok: false, error: 'Use inches such as 4, 4 1/16, or 4.5.' };
  }

  function parseArchitecturalLength(value) {
    // AN iPAD TYPES CURLY QUOTES. Smart punctuation turns 12'-6" into
    // 12’-6”, and the prime marks ′ ″ are what a drafter pastes from a
    // spec; all of them mean feet and inches here (audit 5.2).
    const raw = String(value ?? '').trim()
      .replace(/[\u2018\u2019\u2032]/g, "'")
      .replace(/[\u201C\u201D\u2033]/g, '"');
    if (!raw) return { ok: false, error: 'Enter a dimension such as 8-1 1/8.' };
    if (/^[+-]?0(?:\.0+)?$/.test(raw)) return architecturalLengthResult(0);

    // A METRIC SUFFIX FORCES METRES ON ANY DRAWING (jb, 10 Nov: "21m" in
    // the LENGTH box of an imperial drawing was refused, then "21.6M"; "a
    // trailing m means metres, whatever the drawing's units are"). The
    // imperial reader runs for every typed length -- LENGTH box, dimension
    // and property boxes, the trace and lot cards -- so the suffix is read
    // HERE, once, and every one of them takes it. `m`, `cm` and `mm`, any
    // case, a space or none; nothing imperial ever ends in an m, so the
    // branch cannot steal a feet-inches reading. Not snapped to the
    // sixteenth, for the reason parseLength gives below: 21.6 m is
    // 850.394", and the snap would hand back 850.375" -- half a
    // millimetre the drafter did not type.
    const metricTyped = parseMetricSuffix(raw);
    if (metricTyped) return metricTyped;

    let match = raw.match(/^([+-]?\d+(?:\.\d+)?)\s*(?:'|ft)\s*(.*)$/i);
    if (match) {
      const feetValue = Number(match[1]);
      const inchesText = match[2].replace(/^-/, '').trim();
      const parsedInches = parseInchesComponent(inchesText);
      if (!parsedInches.ok) return parsedInches;
      const sign = match[1].startsWith('-') ? -1 : 1;
      return architecturalLengthResult(sign * (Math.abs(feetValue) * 12 + parsedInches.inches));
    }

    match = raw.match(/^([+-]?\d+)\s*-\s*(.+)$/);
    if (match) {
      const parsedInches = parseInchesComponent(match[2]);
      if (!parsedInches.ok) return parsedInches;
      const feetValue = Number(match[1]);
      const sign = match[1].startsWith('-') ? -1 : 1;
      return architecturalLengthResult(sign * (Math.abs(feetValue) * 12 + parsedInches.inches));
    }

    if (/(?:inches|inch|in)\.?$|"$/.test(raw)) {
      const sign = raw.startsWith('-') ? -1 : 1;
      const parsed = parseInchesComponent(raw.replace(/^[+-]/, ''));
      return parsed.ok ? architecturalLengthResult(sign * parsed.inches) : parsed;
    }

    // FEET, A SPACE, INCHES. Movie, 16 Oct: "if they type 14-6 or 14 6 or
    // 14'6 or 14'6" or 14'-6" all interpreted as 14'-6"" -- and "14 6" was
    // the one of his six forms this parser refused. The space is the
    // separator a drafter reaches for when the foot mark is a shifted key
    // away, and the hyphen branch above already reads the same two numbers
    // the same way.
    //
    // AND "14 1/2" IS FOURTEEN FEET AND HALF AN INCH, not fourteen and a half
    // inches. This field reads a bare number as feet, so the first number is
    // feet whatever follows it -- the same reading that makes "14 6" into
    // 14'-6". AutoCAD reads 14 1/2 as inches in an architectural field; the
    // difference is deliberate, and said here so nobody "fixes" it.
    //
    // AFTER THE INCH-MARK BRANCH, not before it: `4 1/16"` ends in an inch
    // mark and is four and a sixteenth INCHES, which that branch reads
    // first. Only a second number with no mark on it reaches here.
    match = raw.match(/^([+-]?\d+)\s+(\d.*)$/);
    if (match) {
      const parsedInches = parseInchesComponent(match[2]);
      if (!parsedInches.ok) return parsedInches;
      const feetValue = Number(match[1]);
      const sign = match[1].startsWith('-') ? -1 : 1;
      const spacedInches = parsedInches.inches;
      return architecturalLengthResult(sign * (Math.abs(feetValue) * 12 + spacedInches));
    }

    if (/^[+-]?\d+(?:\.\d+)?$/.test(raw)) {
      return architecturalLengthResult(Number(raw) * 12);
    }

    return { ok: false, error: `Use 15 for feet, 15-6 or 15 6 for feet and inches, 5" for inches, or 6.5m for metres.` };
  }

  // AN INCHES-ONLY BOX (jb, 22 Nov 2026: "DECK DROP IN ... can we allow to
  // put in fractions - i'm trying and put in 4-5/8" -- decimals already
  // went). The box says IN, so a bare number is INCHES, never feet: 4,
  // 4.625, 5/8, 4 5/8, 4 5/8", 4 5/8 in. The hyphen in 4-5/8 joins the
  // whole inch to its fraction the way a drafter writes it.
  //
  // FEET IF THE DRAFTER SAYS FEET (jb, same morning: "if they want to enter
  // in feet using 10ft 4" or 10'-4 or 10-4 can we do that?" and "0-4 5/8""):
  // a foot mark or ft, or a dash with a WHOLE number after it, is feet-and-
  // inches and goes to parseArchitecturalLength, which also gives the metric
  // suffix (100mm). So 4-5/8 is 4 5/8", 10-4 is 124", 0-4 5/8 is 4 5/8".
  // Snapped to the sixteenth, the grain formatInchesOnly prints.
  function parseInches(value) {
    const refused = { ok: false, error: `Use inches such as 4, 4 5/8, 4-5/8 or 4.625, or feet such as 10'-4.` };
    let text = String(value ?? '').trim()
      .replace(/[\u201C\u201D\u2033]/g, '"')
      .replace(/[\u2018\u2019\u2032]/g, "'")
      .replace(/[\u2012\u2013\u2014\u2212]/g, '-');
    if (!text) return refused;
    const negative = /^-/.test(text);
    text = text.replace(/^[+-]/, '');
    const fractionDash = /^(\d+(?:\.\d+)?)\s*-\s*(\d+\s*\/\s*\d+\s*(?:"|in(?:ch|ches)?\.?)?)$/i.exec(text);
    if (fractionDash) text = `${fractionDash[1]} ${fractionDash[2]}`;
    const inches = parseInchesComponent(text);
    let result = inches.ok && !/['-]|ft/i.test(text) ? inches : null;
    if (!result && /'|ft|-\s*\d|\d\s*(?:mm|cm|m)$/i.test(text)) {
      const long = parseArchitecturalLength(text);
      if (long.ok) result = long;
    }
    if (!result || !Number.isFinite(result.inches)) return refused;
    return architecturalLengthResult((negative ? -1 : 1) * result.inches);
  }

  // Joist depth, spacing, and sheathing are inch-scale values, so a bare number
  // or fraction reads as inches; anything with feet marks parses architecturally.
  function parseAssemblyInches(value) {
    const component = parseInchesComponent(String(value ?? '').trim());
    if (component.ok && component.inches > 0) return architecturalLengthResult(component.inches);
    return parseArchitecturalLength(value);
  }

  // ── A LENGTH IN THE DRAWING'S OWN UNIT ────────────────────────────────
  //
  // Movie, 6 Nov: "i switched to METRIC but the length box is still
  // IMPERIAL". The LENGTH box, the strip's readout and the tag that rides
  // the cursor all printed through formatArchitecturalInches whatever the
  // switch said, so a metric drawing read 160'-1 7/8" at the one place the
  // drafter looks while drawing. These two are the pair the box uses:
  // the same `units` test as dimensionEnv's label, with imperial as the
  // fall-through for the same reason (an absent or odd `units` still has to
  // print something).
  function formatLength(feet, units) {
    return units === 'metric' ? formatMetres(feet) : formatArchitecturalInches(feet * 12);
  }

  // ── A DIMENSION'S OWN UNITS (jb, 10 Nov) ──────────────────────────────
  //
  // "nothing checked - would be go with current drawing imp or metric
  // selection. or they could select either IMPERIAL or METRIC or third
  // option IMPERIAL / METRIC would display both on the same line". A
  // dimension record may carry `units`: 'imperial', 'metric' or 'both'. No
  // key (the default, and every dimension drawn before today) follows the
  // drawing's switch through formatLength. Both on one line is the imperial
  // figure, a slash, the metres -- the order the chip is named in.
  const DIMENSION_UNITS = Object.freeze(['imperial', 'metric', 'both']);
  // ── A DIMENSION ROUNDED TO READ CLEAN (jb, 24 Dec 2026) ───────────────
  //
  // "sometimes dimensions are 3'-6 9/16" ... and the exact dims don't matter
  // because its more just a dimension to show space for a person to walk
  // between.. i'd like the dimension to show only 3'-6" ... round to nearest
  // 1/2" up or down", then "1/2" , 1", 6", or to nearest FOOT ... DEFAULT
  // nearest 1" rounding DOWN". A dimension may carry `round`: a step, down or
  // up. No key reads as measured. ONLY THE FIGURE changes -- what it measures and the
  // line stay. It rounds the figure as it would have read (the sixteenth), so
  // a length a hair over 3'-6" never goes UP to 3'-7". Imperial only: metres
  // read as measured. A length that would round away to nothing keeps its
  // own figure.
  const DIMENSION_ROUNDS = Object.freeze(['half-down', 'half-up', 'inch-down', 'inch-up',
    'six-down', 'six-up', 'foot-down', 'foot-up']);
  function roundDimensionInches(inches, round) {
    if (!DIMENSION_ROUNDS.includes(round)) return inches;
    const [size, way] = round.split('-');
    const step = { half: 0.5, inch: 1, six: 6, foot: 12 }[size];
    const read = Math.round(inches * 16) / 16;
    const out = Math[way === 'up' ? 'ceil' : 'floor'](read / step) * step;
    return out > 0 ? out : inches;
  }
  function formatDimension(feet, drawingUnits, dimensionUnits, round) {
    const mode = DIMENSION_UNITS.includes(dimensionUnits) ? dimensionUnits
      : (drawingUnits === 'metric' ? 'metric' : 'imperial');
    if (mode === 'metric') return formatLength(feet, mode);
    const text = inchesOnlyUnderAFoot(formatArchitecturalInches(roundDimensionInches(feet * 12, round)));
    return mode === 'both' ? `${text} / ${formatMetres(feet)}` : text;
  }
  // WORDS ON A DIMENSION (jb, 13 Dec 2026: "double click the dims and
  // change what is say or add to it (i want to add HEEL after this
  // dimension)"). A dimension may carry `text`; `<>` in it stands for the
  // measured figure -- the AutoCAD habit -- so `<> HEEL` reads 1'-0" HEEL and
  // still follows the length. Text with no `<>` is fixed and says only that.
  // No text, or blank, is the measured figure.
  function dimensionText(figure, template) {
    const t = typeof template === 'string' ? template : '';
    return t.trim() ? t.split('<>').join(String(figure)) : String(figure);
  }
  // What a typed box means, given the figure it opened with: '' (back to the
  // measured figure), or the template to keep. Where the figure is still in
  // what was typed it becomes `<>`, so words before or after it ride along.
  function dimensionTemplate(typed, figure) {
    const s = String(typed ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!s || s === '<>') return '';
    if (s.includes('<>')) return s;
    const f = String(figure ?? '');
    const at = f ? s.indexOf(f) : -1;
    if (at < 0) return s;
    const t = s.slice(0, at) + '<>' + s.slice(at + f.length);
    return t === '<>' ? '' : t;
  }
  // A DIMENSION UNDER A FOOT READS IN INCHES ALONE (jb, 30 Nov 2026: "for
  // the dims of 3 1/2" and 5 1/2" can you take off the (0'-) part"). On the
  // dimension's figure only: every other length box keeps its feet. A piece
  // under an inch keeps just the fraction ("0'-0 1/2"" reads 1/2").
  function inchesOnlyUnderAFoot(text) {
    const s = String(text);
    if (!/^0'-/.test(s)) return s;
    const rest = s.slice(3);
    return /^0 \d/.test(rest) ? rest.slice(2) : rest;
  }

  // WHAT A TYPED LENGTH MEANS ON A METRIC DRAWING: a bare number is METRES,
  // because metres is what the box shows -- the door and window boxes show
  // millimetres and so read a bare number as millimetres (11-floor-openings-
  // fixtures.js), and the rule both keep is "a bare number is the unit the
  // box is showing". `mm`, `cm` and `m` say otherwise in so many words.
  // Anything else -- 12-6, 12'6", 42" -- still goes to the imperial reader,
  // so a drafter who thinks in feet is never refused on a metric sheet.
  //
  // NOT snapped to the sixteenth: 3.600 m is 141.732", and the imperial
  // snap would hand back 141.75" -- 3.6005 m, half a millimetre the drafter
  // did not type. The millimetre is the metric grid (formatMetres).
  const METRES_PER_UNIT = { mm: 0.001, cm: 0.01, m: 1 };
  // "21m", "21.6 M", "2160cm", "21600mm": a number with a metric suffix, in
  // inches, or null when the text is not that. The suffix is required here;
  // parseLength's metric branch is where a BARE number is metres.
  function parseMetricSuffix(raw) {
    const match = String(raw ?? '').trim().match(/^([+-]?\d+(?:\.\d+)?)\s*(mm|cm|m)$/i);
    if (!match) return null;
    const metres = Number(match[1]) * METRES_PER_UNIT[match[2].toLowerCase()];
    return { ok: true, inches: metres / 0.0254 };
  }
  function parseLength(value, units) {
    if (units !== 'metric') return parseArchitecturalLength(value);
    const raw = String(value ?? '').trim();
    const match = raw.match(/^([+-]?\d+(?:\.\d+)?)\s*(mm|cm|m)?$/i);
    if (match) {
      const metres = Number(match[1]) * METRES_PER_UNIT[(match[2] || 'm').toLowerCase()];
      return { ok: true, inches: metres / 0.0254 };
    }
    const imperial = parseArchitecturalLength(value);
    if (imperial.ok) return imperial;
    return { ok: false, error: 'Use 3.6 for metres, 3600 mm for millimetres, or 12-6 for feet and inches.' };
  }

  window.DraftFormatters = {
    formatArchitecturalInches,
    formatInchesOnly,
    formatMetres,
    formatLength,
    formatDimension,
    dimensionText,
    dimensionTemplate,
    DIMENSION_UNITS,
    DIMENSION_ROUNDS,
    parseArchitecturalLength,
    parseAssemblyInches,
    parseInches,
    parseLength,
  };
})();
}
