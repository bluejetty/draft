// A PDF OF THE SHEETS, WRITTEN HERE (jb, 11 Nov 2026: "make paper print
// cost 2 bone" -- which only works if paper and PDF are two different
// presses, and the browser's print window is one press for both). So the
// print card's SAVE PDF draws each sheet at 300 dpi, the same canvas the
// printer gets, and writes it into a PDF of its own: one image to a page at
// the paper's size. No library: a PDF of full-page images is a catalog, a
// page tree, and per page a Page, a content stream of one `Do`, and an image
// XObject -- plus the cross-reference table, which is the only part that
// needs care (byte offsets, so everything is counted in bytes, not chars).
//
// THE PIXELS GO IN LOSSLESS. A sheet is line work and small text, where a
// JPEG rings; the image is raw pixels under FlateDecode, which the browser's
// CompressionStream('deflate') writes as the zlib stream PDF wants. Line
// drawings deflate to a few hundred kilobytes a sheet. Where there is no
// CompressionStream (none of the tested browsers), a JPEG at 0.95 under
// DCTDecode stands in, so the press still works.
//
// A SHEET WITH NO COLOUR GOES IN AS GREY (jb, 16 Dec 2026, after a plan
// set came in at 5-7 MB: "can you shrink them without losing details").
// Most sheets are black line work on white, where red, green and blue are
// the same number in every pixel, so storing all three is the same picture
// three times. Such a sheet is written as one grey channel (DeviceGray):
// the same pixels exactly, about a third of the data before the compressor.
// One pixel whose channels differ (a coloured view, a red markup) keeps the
// whole sheet in RGB, so nothing that has colour loses it.
//
// B&W ASKS FOR GREY OUTRIGHT. Real sheets nearly always carry a little
// colour (the logo, a tinted line), so the rule above rarely fires on its
// own. When the print card is on B&W, the caller passes grey: true and
// every sheet goes in as one grey channel, colour or not: the same line
// work at the same 300 dpi, about half the file (an 8-sheet set went from
// 1.9 MB to 0.9 MB). Grey is the usual luminance mix of red, green, blue.
//
// OR AS DRAWING (jb, 16 Dec 2026: "an option to save PDF as vector, or
// save PDF as flattened"). A page whose canvas came from
// DraftPdfCanvas.create (pdf-canvas.js) carries no pixels at all: its
// painting was recorded as PDF lines and text, and goes in as that, with
// the app's type embedded. Objects are numbered as they are needed for
// that reason -- a vector page brings fonts and pictures of its own.
//
// Pure: canvases in, a Blob out. Nothing here touches the page.
if (!window.DraftPdfWriter) {
(() => {
  const enc = new TextEncoder();
  const bytes = s => enc.encode(s);

  // True when every pixel's red, green and blue are equal: a sheet with no
  // colour in it, which can go in as one grey channel without changing a
  // single pixel.
  const isGrey = rgba => {
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i] !== rgba[i + 1] || rgba[i + 1] !== rgba[i + 2]) return false;
    }
    return true;
  };

  // Raw pixels off the canvas, deflated: one grey channel for a sheet with
  // no colour, otherwise RGB. Either way the alpha is dropped before the
  // compressor sees it; the alpha of a painted sheet is 255.
  const flateImage = async (canvas, forceGrey) => {
    const { width, height } = canvas;
    const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    const exact = isGrey(rgba);
    const grey = forceGrey || exact;
    let raw;
    if (exact) {
      raw = new Uint8Array(width * height);
      for (let i = 0, j = 0; i < rgba.length; i += 4, j += 1) raw[j] = rgba[i];
    } else if (grey) {
      raw = new Uint8Array(width * height);
      for (let i = 0, j = 0; i < rgba.length; i += 4, j += 1) {
        raw[j] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29 + 128) >> 8;
      }
    } else {
      raw = new Uint8Array(width * height * 3);
      for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
        raw[j] = rgba[i]; raw[j + 1] = rgba[i + 1]; raw[j + 2] = rgba[i + 2];
      }
    }
    const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
    const data = new Uint8Array(await new Response(stream).arrayBuffer());
    return { width, height, data, filter: 'FlateDecode', colorSpace: grey ? 'DeviceGray' : 'DeviceRGB' };
  };
  const jpegImage = async canvas => {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
    if (!blob) throw new Error('the sheet could not be encoded');
    const data = new Uint8Array(await blob.arrayBuffer());
    return { width: canvas.width, height: canvas.height, data, filter: 'DCTDecode', colorSpace: 'DeviceRGB' };
  };
  const encodeImage = (canvas, grey) => (typeof CompressionStream === 'function'
    ? flateImage(canvas, grey) : jpegImage(canvas));

  const deflate = async raw => {
    if (typeof CompressionStream !== 'function') return null;
    const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  };

  // A picture off a VECTOR sheet (a logo, a 3D view): its pixels, deflated,
  // with its transparency as a soft mask where it has any.
  const pictureObjects = async ({ rgba, width, height }, alloc, put) => {
    const pixels = width * height;
    let opaque = true, colour = false;
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i + 3] !== 255) opaque = false;
      if (rgba[i] !== rgba[i + 1] || rgba[i + 1] !== rgba[i + 2]) colour = true;
    }
    const raw = new Uint8Array(pixels * (colour ? 3 : 1));
    for (let i = 0, j = 0; i < rgba.length; i += 4) {
      if (colour) { raw[j++] = rgba[i]; raw[j++] = rgba[i + 1]; raw[j++] = rgba[i + 2]; } else raw[j++] = rgba[i];
    }
    const n = alloc();
    let smask = '';
    if (!opaque) {
      const a = new Uint8Array(pixels);
      for (let i = 0, j = 0; i < rgba.length; i += 4, j += 1) a[j] = rgba[i + 3];
      const m = alloc();
      const packed = await deflate(a);
      put(m, [`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceGray `
        + `/BitsPerComponent 8 ${packed ? '/Filter /FlateDecode ' : ''}/Length ${(packed || a).length} >>\nstream\n`, packed || a, '\nendstream']);
      smask = `/SMask ${m} 0 R `;
    }
    const packed = await deflate(raw);
    put(n, [`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /${colour ? 'DeviceRGB' : 'DeviceGray'} `
      + `/BitsPerComponent 8 /Interpolate true ${smask}${packed ? '/Filter /FlateDecode ' : ''}/Length ${(packed || raw).length} >>\nstream\n`,
    packed || raw, '\nendstream']);
    return n;
  };

  // pages: [{ canvas, widthIn, heightIn }] -- the canvas is read here and
  // may be released by the caller afterwards. title: the document's name.
  // grey: true writes every sheet as one grey channel (the B&W press).
  //
  // A canvas from DraftPdfCanvas.create (canvas.pdfVector) is a VECTOR
  // sheet: its drawing goes in as drawing (pdf-canvas.js). Any other canvas
  // goes in as a picture, as it always has. One file can hold both.
  const write = async ({ pages, title = 'Sheets', grey = false }) => {
    if (!pages?.length) throw new Error('no sheets to write');

    // Objects by number, allocated as they are needed (1 catalog, 2 pages,
    // 3 info, then whatever each page brings) and written in any order. The
    // parts are byte chunks; offsets are summed as they are pushed so the
    // xref is right by construction.
    const chunks = [];
    const offsets = [];
    let length = 0;
    let next = 4;
    const alloc = () => next++;
    const push = part => {
      const b = part instanceof Uint8Array ? part : bytes(part);
      chunks.push(b);
      length += b.length;
    };
    const object = (n, body) => {
      offsets[n] = length;
      push(`${n} 0 obj\n`);
      if (Array.isArray(body)) body.forEach(push); else push(body);
      push('\nendobj\n');
    };
    const safe = s => String(s).replace(/[\\()]/g, m => `\\${m}`).replace(/[^\x20-\x7e]/g, '');

    push('%PDF-1.4\n%âãÏÓ\n');
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    object(3, `<< /Title (${safe(title)}) /Producer (ROUGH-DRAFTER) /CreationDate (D:${stamp}) >>`);

    const vectors = pages.filter(page => page.canvas?.pdfVector).map(page => page.canvas.pdfVector);
    const vec = vectors.length ? await window.DraftPdfCanvas.writer({
      contexts: vectors, alloc, put: object, deflate, bytes,
      encodeImage: image => pictureObjects(image, alloc, object),
    }) : null;

    const kids = [];
    for (const page of pages) {
      const n = alloc();
      kids.push(n);
      const w = (page.widthIn * 72).toFixed(2);
      const h = (page.heightIn * 72).toFixed(2);
      if (page.canvas?.pdfVector) {
        const { resources, contents } = await vec.page(page.canvas.pdfVector, +w, +h);
        object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources ${resources} /Contents ${contents} 0 R >>`);
        continue;
      }
      const img = await encodeImage(page.canvas, grey);
      const contents = alloc(), image = alloc();
      object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] `
        + `/Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${contents} 0 R >>`);
      const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
      object(contents, `<< /Length ${bytes(content).length} >>\nstream\n${content}\nendstream`);
      object(image, [
        `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} `
        + `/ColorSpace /${img.colorSpace} /BitsPerComponent 8 /Filter /${img.filter} /Length ${img.data.length} >>\nstream\n`,
        img.data,
        '\nendstream',
      ]);
    }
    if (vec) await vec.finish();
    object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${kids.map(n => `${n} 0 R`).join(' ')}] >>`);

    const count = next;
    const xref = length;
    push(`xref\n0 ${count}\n0000000000 65535 f \n`);
    for (let n = 1; n < count; n += 1) {
      push(offsets[n] == null ? '0000000000 65535 f \n' : `${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
    }
    push(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(chunks, { type: 'application/pdf' });
  };

  window.DraftPdfWriter = Object.freeze({ write });
})();
}
