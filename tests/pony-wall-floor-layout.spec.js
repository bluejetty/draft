// NO STAIR WALL / RAIL ON THE FLOOR LAYOUT (jb, 13 Dec 2026, his 2 2ND FL
// LAYOUT (FLOOR) beside the stair opening): "can you remove the stair' wall/rail
// from the floor layout". The HANDRAIL / GUARDRAIL / PONY wall stays on the
// WALLS plans; the FLOOR LAYOUT (MODEL and the CONSTRUCTION LAYOUT floor
// sheets) shows the floor, its joists and the stair opening only.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const HOUSE = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
// The handrail wall along TIMBERHOUSE's 2ND FL opening (as tests/pony-walls.spec.js).
const PONY = { id: 'wall-pony', start: { x: -13.958, z: -15.0833 }, end: { x: -5.4167, z: -15.0833 }, levelId: 5, view: 'plan',
  wallType: 'stud_2x4', baseHeight: 0, topHeight: 3.5, refLine: 'left', pony: {}, own: ['topHeight', 'wallType'] };
const WITH = { ...HOUSE, walls: [...HOUSE.walls, PONY] };

async function shown(page, view, level) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: WITH, bucket: 'model-drawing', url: `/MODEL.html?left=1&right=0&level=${level}&view=${view}`, webgl: false });
  const list = await page.evaluate(() => { paint(); return JSON.parse(document.querySelector('#plan').getAttribute('data-pony-plan') || '[]'); });
  expect(errors).toEqual([]);
  return list.map(p => p.id);
}

test('MODEL: the handrail wall is on the walls plan, not the floor layout', async ({ page }) => {
  expect(await shown(page, 'plan', 5)).toContain('wall-pony');
});

test('MODEL: floor layout of its own level leaves it off', async ({ page }) => {
  expect(await shown(page, 'floor', 5)).toEqual([]);
});

test('MODEL: floor layout of the level below leaves it off too', async ({ page }) => {
  expect(await shown(page, 'floor', 3)).toEqual([]);
});

test('LAYOUT: the floor sheet draws the same with or without the handrail wall', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const same = await page.evaluate(({ a, b }) => {
    const draw = (saved, level, view) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200; canvas.height = 900;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1200, 900);
      window.DraftLayoutPlan.drawPlan(ctx, p => ({ x: (p.x + 40) * 25, y: (p.z + 30) * 25 }), saved, level, { view });
      return canvas.toDataURL();
    };
    return {
      floor5: draw(a, 5, 'floor') === draw(b, 5, 'floor'),
      floor3: draw(a, 3, 'floor') === draw(b, 3, 'floor'),
      plan5: draw(a, 5, 'plan') === draw(b, 5, 'plan'),
    };
  }, { a: HOUSE, b: WITH });
  expect(same.floor5).toBe(true);
  expect(same.floor3).toBe(true);
  // The walls sheet still draws it.
  expect(same.plan5).toBe(false);
});
