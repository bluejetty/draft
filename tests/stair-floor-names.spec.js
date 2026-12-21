// STAIRS NAMED BY THE FLOOR THEY SERVE (jb, 21 Dec 2026): "can we name the
// main fl to basement stairs BASEMENT STAIRS and the main floor to 2nd floor
// 2ND FL STAIRS.. if there is a 3rd floor or 4th floor etc it would continue
// like that 3RD FL STAIRS for 2nd to 3rd floor etc".
//
// - OBJ / PROP's title on a picked stair leads with that name.
// - The STAIR ANNOTATION headings use the same name.
// - Counted up the floors, whatever the levels are called: the stair on the
//   3rd floor stack level is 3RD FL STAIRS, then 4TH FL ...
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-s2-stair-heads.draft'), 'utf8'));

async function open(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url: '/MODEL.html?left=1&lpane=build&right=1&level=3&view=plan', webgl: false });
  await page.waitForTimeout(300);
  await page.locator('#objprop-tab').click();
  return errors;
}

test('OBJ / PROP title: the main floor stair is BASEMENT STAIRS, the 2nd floor stair 2ND FL STAIRS; the note says the same', async ({ page }) => {
  const errors = await open(page);
  const titleOf = levelId => page.evaluate(id => {
    const st = drawing.stairs.find(s => Number(s.levelId) === id);
    selection = [{ type: 'stair', item: st }];
    renderObjProp();
    return document.querySelector('#objprop [data-objprop-title]').textContent;
  }, levelId);
  expect(await titleOf(3)).toMatch(/^BASEMENT STAIRS \u2014 \d+R @ /);
  expect(await titleOf(5)).toMatch(/^2ND FL STAIRS \u2014 \d+R @ /);
  const heads = await page.evaluate(() => ModelStairInfo.text().body.split('\n').filter(l => / STAIRS$/.test(l)));
  expect(heads).toEqual(['2ND FL STAIRS', 'BASEMENT STAIRS']);
  expect(errors).toEqual([]);
});

test('a 3rd and 4th floor carry on: 3RD FL STAIRS, 4TH FL STAIRS, whatever the levels are named', async ({ page }) => {
  const errors = await open(page);
  const names = await page.evaluate(() => {
    const floors = [{ id: 3, name: 'MAIN FL' }, { id: 5, name: 'UPPER' }, { id: 7, name: 'LOFT' }, { id: 9, name: 'TOP' }];
    const levels = {
      floors,
      riseFtFor: id => {
        const i = floors.findIndex(f => f.id === id);
        return i === 0 ? { riseFt: 9, landing: 'the basement slab' } : { riseFt: 9, landing: `the ${floors[i - 1].name} subfloor` };
      },
    };
    return floors.map(f => ModelStairInfo.floorName({ levelId: f.id }, levels));
  });
  expect(names).toEqual(['BASEMENT', '2ND FL', '3RD FL', '4TH FL']);
  expect(errors).toEqual([]);
});
