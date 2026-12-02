const { test } = require('@playwright/test');
const fs = require('fs');
const h = require('./helpers');
const FILE = JSON.parse(fs.readFileSync(process.env.JB_FILE, 'utf8'));
if (process.env.MOD) { const d = FILE.fenestrations.find(f => f.id === 'fenestration-639'); Object.assign(d, { type: 'window', layer: 'A-GLAZ', sillHeight: 6+8/12, headHeight: 8+8/12 }); }
test('s3', async ({ page }) => {
  page.on('pageerror', e => console.log('PAGEERR', e.message));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: FILE, url: '/MODEL.html?level=1&left=1&lpane=drafting&view=cut%3A4&mode=day' });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: process.env.OUT + '/s3'+(process.env.MOD||'')+'.png' });
  console.log('HITS', await page.evaluate(() => {
    const r = document.getElementById('plan').getBoundingClientRect();
    const out = [];
    for (let y = 300; y < 680; y += 40) for (let x = 380; x < 1000; x += 40) {
      const w = toWorld(x - r.left, y - r.top);
      const hs = hitsAt(w);
      if (x===380&&y===300 || x===980&&y===660) out.push(['tw',x,y,w]);
      if (hs.length) out.push([x, y, Math.round(w.x*10)/10, Math.round(w.z*10)/10, hs.map(h => h.type + ':' + (h.item && h.item.id))]);
    }
    return JSON.stringify(out.slice(0, 40));
  }));
  await page.screenshot({ path: process.env.OUT + '/s3b.png' });
});
