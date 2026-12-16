The same faces as ../*.woff2, as TrueType, for the VECTOR kind of SAVE PDF.

A PDF can embed TrueType but not woff2, so pdf-canvas.js fetches these (only
when a vector PDF is written) and embeds them whole. They are the woff2 files
unpacked, nothing more: same Latin subset, same glyphs, same metrics, so text
in the PDF lands exactly where the screen and the flattened sheet put it.

Barlow, Barlow Condensed and DM Mono are SIL Open Font License 1.1; the
license and copyright notices are in ../OFL.txt, which covers these copies.

To add a weight: unpack its woff2 (fontTools: TTFont(path); .flavor = None;
.save(...)) beside these and add it to FAMILIES in pdf-canvas.js.
