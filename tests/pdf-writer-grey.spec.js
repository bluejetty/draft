// A SHEET WITH NO COLOUR GOES INTO THE PDF AS GREY.
//
// jb, 16 Dec 2026, after a plan set came in at 5-7 MB: "can you shrink them
// without losing details", "without pixelization". Most sheets are black
// line work on white, where red, green and blue are equal in every pixel,
// so pdf-writer.js stores such a sheet as one grey channel: the same pixels
// exactly, a third of the data. One coloured pixel keeps the sheet in RGB.
const { test, expect } = require('@playwright/test');

test('a black-and-white sheet is written grey, smaller, and reads back pixel for pixel', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1' && window.DraftPdfWriter);
  const got = await page.evaluate(async () => {
    // A small drawing: white sheet, black and grey lines, black text.
    const sheet = (withRed) => {
      const c = document.createElement('canvas');
      c.width = 1700; c.height = 1100;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.strokeStyle = '#000'; g.lineWidth = 3;
      for (let i = 0; i < 40; i += 1) { g.beginPath(); g.moveTo(100 + i * 35, 100); g.lineTo(200 + i * 30, 900); g.stroke(); }
      g.strokeStyle = '#888'; g.lineWidth = 1;
      for (let y = 120; y < 1000; y += 12) { g.beginPath(); g.moveTo(1200, y); g.lineTo(1600, y + 40); g.stroke(); }
      g.fillStyle = '#000'; g.font = '28px Arial'; g.fillText('MAIN FL PLAN 1/4" = 1\'-0"', 120, 1000);
      if (withRed) { g.fillStyle = '#d00'; g.fillRect(1500, 60, 40, 20); }
      return c;
    };
    const greyCanvas = sheet(false);
    const colourCanvas = sheet(true);
    const write = async canvas => new Uint8Array(await (await window.DraftPdfWriter.write({
      title: 'test', pages: [{ canvas, widthIn: 17, heightIn: 11 }],
    })).arrayBuffer());
    const grey = await write(greyCanvas);
    const colour = await write(colourCanvas);
    const text = b => new TextDecoder('latin1').decode(b);

    // Read the grey sheet's image back out with pdf.js and compare pixels.
    await new Promise((resolve, reject) => {
      const s = document.createElement('script'); s.src = './vendor/pdf-3.11.174.min.js';
      s.onload = resolve; s.onerror = reject; document.head.appendChild(s);
    });
    const lib = window.pdfjsLib || window['pdfjs-dist/build/pdf'];
    lib.GlobalWorkerOptions.workerSrc = './vendor/pdf-3.11.174.worker.min.js';
    const doc = await lib.getDocument({ data: grey.slice() }).promise;
    const pg = await doc.getPage(1);
    const viewport = pg.getViewport({ scale: 1700 / 1224 });
    const out = document.createElement('canvas');
    out.width = Math.round(viewport.width); out.height = Math.round(viewport.height);
    await pg.render({ canvasContext: out.getContext('2d'), viewport }).promise;
    const a = greyCanvas.getContext('2d').getImageData(0, 0, 1700, 1100).data;
    const b = out.getContext('2d').getImageData(0, 0, out.width, out.height).data;
    let worst = 0;
    if (out.width === 1700 && out.height === 1100) {
      for (let i = 0; i < a.length; i += 4) worst = Math.max(worst, Math.abs(a[i] - b[i]), Math.abs(a[i] - b[i + 1]), Math.abs(a[i] - b[i + 2]));
    } else worst = 999;
    return {
      greySpace: (text(grey).match(/\/ColorSpace \/(\w+)/) || [])[1],
      colourSpace: (text(colour).match(/\/ColorSpace \/(\w+)/) || [])[1],
      greySize: grey.length, colourSize: colour.length, worst,
    };
  });
  expect(got.greySpace, 'no colour: one grey channel').toBe('DeviceGray');
  expect(got.colourSpace, 'one red patch keeps the sheet in colour').toBe('DeviceRGB');
  expect(got.greySize, 'grey is much smaller than the same sheet in RGB').toBeLessThan(got.colourSize * 0.7);
  expect(got.worst, 'every pixel reads back as drawn').toBeLessThanOrEqual(2);
});

test('grey: true (the B&W press) writes even a coloured sheet as one grey channel', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1' && window.DraftPdfWriter);
  const space = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 300;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 300);
    g.fillStyle = '#1e6fd0'; g.fillRect(50, 50, 120, 60); g.strokeStyle = '#000'; g.strokeRect(10, 10, 380, 280);
    const b = new Uint8Array(await (await window.DraftPdfWriter.write({
      pages: [{ canvas: c, widthIn: 4, heightIn: 3 }], grey: true,
    })).arrayBuffer());
    return (new TextDecoder('latin1').decode(b).match(/\/ColorSpace \/(\w+)/) || [])[1];
  });
  expect(space).toBe('DeviceGray');
});
