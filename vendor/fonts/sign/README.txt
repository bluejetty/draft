SIGN FONTS -- the faces BUILD > SIGN can raise as 3D lettering.

jb, 17 Dec 2026: "pick some fairly standard basic looking ones that would be
good for signage". These four, all Bold:

  Oswald-Bold.ttf      OSWALD       tall, condensed -- a storefront name
  Montserrat-Bold.ttf  MONTSERRAT   wide, clean, modern
  Roboto-Bold.ttf      ROBOTO       plain everyday, the Arial look
  RobotoSlab-Bold.ttf  ROBOTO SLAB  slab serif -- a classic sign

Oswald and Montserrat are SIL Open Font License 1.1 (OFL-Oswald.txt,
OFL-Montserrat.txt); Roboto and Roboto Slab are Apache 2.0 (LICENSE-*.txt).
Neither license declares a Reserved Font Name, so the files here are each
family's own TTF cut down to the Latin letters a sign uses (U+0020-007E,
U+00A0-00FF and the common quotes, dashes, bullet, ellipsis and euro), with
the kerning kept and the hinting dropped:

  pyftsubset Oswald-Bold.ttf --unicodes="U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026,U+20AC" --layout-features=kern --no-hinting

TO ADD A FONT: put its .ttf (or .otf) beside these, with its license, and
add one line to FONTS in signs.js -- { key, label, file }. That is all; the
lettering is read from the file itself (opentype.js, vendor/opentype-1.3.4).
Only fonts whose license allows them to be shipped inside an app go here --
the SIL OFL and Apache faces on Google Fonts do; the fonts that come with
Windows or a Mac (Arial among them) do not.
