// A PANEL FASCIA IS SOLID (jb, 7 Dec 2026): "if its used in the FASCIA
// don't put any panels .. only use solid for FASCIA". A roof whose fascia
// is PANEL (or PANEL with BATTENS) draws exactly as the same material's
// SOLID: no panel joints on the board, on any elevation.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const H = require('../proto/harness-env.js');

const FILE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');

const paintAll = fascia => {
  const win = H.loadDraftModules();
  const drawing = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  drawing.roofs.forEach(r => { r.fasciaFinish = fascia; });
  const env = H.buildEnv(win, drawing);
  return { win, views: H.standardElevationCuts(env).map(cut => JSON.stringify(H.paintElevation(win, env, cut, { finishes: true }).strokes)) };
};

test('the fascia word: PANEL and BATTEN read as SOLID, everything else as itself', () => {
  const WT = H.loadDraftModules().DraftWallTypes;
  const of = id => WT.fasciaFinishIdOf({ fasciaFinish: id });
  expect(['panel_pfm', 'panel_pfm_batten', 'panel_pfm_solid', 'panel_wood', 'panel_wood_batten'].map(of))
    .toEqual(['panel_pfm_solid', 'panel_pfm_solid', 'panel_pfm_solid', 'panel_wood_solid', 'panel_wood_solid']);
  expect(['pfm', 'stucco_dark', 'siding_h'].map(of)).toEqual(['pfm', 'stucco_dark', 'siding_h']);
  expect(WT.fasciaFinishById('panel_wood_batten').id).toBe('panel_wood_solid');
});

for (const [mat, ids] of [['pfm', ['panel_pfm', 'panel_pfm_batten']], ['wood', ['panel_wood', 'panel_wood_batten']]]) {
  test(`every elevation draws a ${mat.toUpperCase()} PANEL fascia exactly as SOLID`, () => {
    const solid = paintAll(`panel_${mat}_solid`).views;
    ids.forEach(id => expect(paintAll(id).views, id).toEqual(solid));
  });
}
