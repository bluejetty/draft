// hologram-panel.js -- HOLOGRAMS ON AND OFF IN 3D (jb, 3 Dec 2026: "on the
// 3D for these ones with holograms it would be nice to see options to turn on
// and off HOLOGRAM types ... if PHASE 1 turned off all the holograms in it
// also turn off, same with PHASE 2 etc ... and then i'd also like to have each
// suite in a list so it will show just each suite without anything else").
//
// The HOLOGRAMS card has two lists:
//
//   BUILDINGS   the holograms as they nest: PHASE 1 ▸ its suites. Unticking
//               one hides it and everything inside it; ▸ opens it to untick
//               a single suite.
//   SUITE TYPES each suite file once, however many times it is placed (jb:
//               "only 1 SUITE TYPE each show the SUITE file for that type").
//               Untick to hide that type everywhere; SHOW ONLY builds that
//               suite's file on its own, with no shells, no other suites and
//               no ground; SHOW ALL goes back.
//
// SUITE OR BUILDING SHELL is read from the file: a hologram whose file was
// saved as a RESIDENTIAL or COMMERCIAL SUITE (source.suiteKind) is a suite,
// anything else (PHASE 1, a SITEPLAN, a house) is a building. Two suites are
// the same TYPE when their files have the same name and the same plan (walls
// and openings); the same name with another plan is listed apart, with the
// building it sits in after its name (1BD · PHASE1, 1BD · PHASE2).
//
// Nothing is rebuilt to hide or show: house-mesh.js tags each face with the
// hologram it came from (hologram.js drawn() ids, "outer/inner" when nested)
// and viewer.js leaves out the ones in `state.holoOff`. Nothing is saved
// into the .draft, and a fresh file opens with every hologram on.
(function () {
  'use strict';
  if (window.DraftViewerHolograms) return;

  const $ = id => document.getElementById(id);
  const V = () => window.DraftViewer;

  let nodes = [];             // the top-level holograms, each { path, name, suite, children, ... }
  let byPath = new Map();     // face hologram id -> node
  let types = [];             // [{ key, label, nodes }]
  let present = new Set();    // the face hologram ids the house was built with
  const offPaths = new Set(); // BUILDINGS rows unticked
  const offTypes = new Set(); // SUITE TYPES rows unticked
  const opened = new Set();   // BUILDINGS rows opened with ▸
  const SOLO_VIEW = Object.freeze({ turn: -8, pitch: 58, fill: 0.85 });
  let soloKey = null;
  let soloCamera = null;
  const soloBuilt = new Map(); // type key -> what buildAlone made (one build a type a file)

  const isSuiteFile = source => {
    const F = window.DraftDrawingFormat;
    return Boolean(F && F.suiteKind && F.suiteKind(source && source.suiteKind));
  };
  const r2 = v => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);

  // The plan of a suite's file: its walls and openings, ids left out.
  function planPrint(source) {
    const walls = (Array.isArray(source.walls) ? source.walls : []).map(w => [w.levelId,
      r2(w.start && w.start.x), r2(w.start && w.start.z), r2(w.end && w.end.x), r2(w.end && w.end.z)].join(','))
      .sort();
    const fens = (Array.isArray(source.fenestrations) ? source.fenestrations : []).map(o => [o.kind || o.type,
      r2(o.offset), r2(o.width)].join(',')).sort();
    return `${walls.join(';')}|${fens.join(';')}`;
  }

  // The holograms as hologram.js drawn() draws them: hidden ones and the
  // ones turned off inside their building left out, ids nested "a/b".
  function treeOf(saved) {
    const top = [];
    const map = new Map();
    const walk = (list, prefix, parent, depth) => {
      if (depth > 4) return;
      (Array.isArray(list) ? list : []).filter(h => h && !h.hidden).forEach(holo => {
        const path = prefix ? `${prefix}/${holo.id}` : String(holo.id);
        const source = holo.source || {};
        const node = { path, holo, parent, name: String(holo.name || '').trim() || 'HOLOGRAM',
          suite: isSuiteFile(source), children: [], type: null };
        map.set(path, node);
        (parent ? parent.children : top).push(node);
        const off = new Set((Array.isArray(holo.hiddenInside) ? holo.hiddenInside : []).map(String));
        walk((Array.isArray(source.holograms) ? source.holograms : []).filter(c => c && !off.has(String(c.id))), path, node, depth + 1);
      });
    };
    walk(saved && saved.holograms, '', null, 0);
    return { top, map };
  }

  // A node is kept when the house has faces of it or of something inside it.
  function prune(list) {
    return list.filter(n => {
      n.children = prune(n.children);
      return present.has(n.path) || n.children.length > 0;
    });
  }

  const outermost = n => { while (n.parent) n = n.parent; return n; };

  function typesOf(map) {
    const groups = new Map();
    map.forEach(n => {
      if (!n.suite || !present.has(n.path)) return;
      const key = `${n.name}\n${planPrint(n.holo.source || {})}`;
      if (!groups.has(key)) groups.set(key, { key, name: n.name, nodes: [] });
      const t = groups.get(key);
      t.nodes.push(n);
      n.type = t;
    });
    const list = [...groups.values()];
    const byName = new Map();
    list.forEach(t => { if (!byName.has(t.name)) byName.set(t.name, []); byName.get(t.name).push(t); });
    byName.forEach(same => {
      if (same.length === 1) { same[0].label = same[0].name; return; }
      same.forEach(t => {
        const shell = outermost(t.nodes[0]);
        t.label = shell === t.nodes[0] ? t.name : `${t.name} · ${shell.name}`;
      });
      const seen = new Map();
      same.forEach(t => {
        const k = seen.get(t.label) || 0;
        seen.set(t.label, k + 1);
        if (k) t.label = `${t.label} (${k + 1})`;
      });
    });
    const coll = new Intl.Collator(undefined, { numeric: true });
    return list.sort((a, b) => coll.compare(a.label, b.label));
  }

  // ── WHICH FACES ARE OFF ────────────────────────────────────────────────
  function recompute() {
    const off = new Set();
    present.forEach(id => {
      const bits = id.split('/');
      for (let i = 1; i <= bits.length; i += 1) {
        if (offPaths.has(bits.slice(0, i).join('/'))) { off.add(id); return; }
      }
      const n = byPath.get(id);
      if (n && n.type && offTypes.has(n.type.key)) off.add(id);
    });
    const v = V();
    v.state.holoOff = off;
    document.body.dataset.holoOff = String(off.size);
    v.applyView();
  }

  const ancestorOff = n => { for (let p = n.parent; p; p = p.parent) if (offPaths.has(p.path)) return true; return false; };

  // ── THE CARD ───────────────────────────────────────────────────────────
  function tick(checked, onChange) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = checked;
    box.addEventListener('change', () => onChange(box.checked));
    return box;
  }

  function treeRow(n) {
    const li = document.createElement('li');
    li.dataset.holo = n.path;
    li.classList.toggle('off', offPaths.has(n.path) || ancestorOff(n));
    const row = document.createElement('div');
    row.className = 'row';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'open';
    open.disabled = !n.children.length;
    open.textContent = opened.has(n.path) ? '▾' : '▸';
    open.title = opened.has(n.path) ? `Close ${n.name}` : `Open ${n.name}: what is inside it`;
    open.addEventListener('click', () => {
      if (opened.has(n.path)) opened.delete(n.path); else opened.add(n.path);
      paint();
    });
    const label = document.createElement('label');
    label.appendChild(tick(!offPaths.has(n.path), on => {
      if (on) offPaths.delete(n.path); else offPaths.add(n.path);
      paint();
      recompute();
    }));
    const name = document.createElement('span');
    name.textContent = n.name;
    label.appendChild(name);
    const kind = document.createElement('span');
    kind.className = 'kind';
    kind.textContent = n.suite ? 'SUITE' : 'BUILDING';
    label.appendChild(kind);
    if (n.children.length) {
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = `${n.children.length}`;
      count.title = `${n.children.length} inside`;
      label.appendChild(count);
    }
    row.append(open, label);
    li.appendChild(row);
    if (n.children.length && opened.has(n.path)) {
      const ul = document.createElement('ul');
      n.children.forEach(c => ul.appendChild(treeRow(c)));
      li.appendChild(ul);
    }
    return li;
  }

  function typeRow(t) {
    const li = document.createElement('li');
    li.dataset.type = t.label;
    li.classList.toggle('off', offTypes.has(t.key));
    const row = document.createElement('div');
    row.className = 'row';
    const label = document.createElement('label');
    label.appendChild(tick(!offTypes.has(t.key), on => {
      if (on) offTypes.delete(t.key); else offTypes.add(t.key);
      paint();
      recompute();
    }));
    const name = document.createElement('span');
    name.textContent = t.label;
    label.appendChild(name);
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = `×${t.nodes.length}`;
    count.title = `Placed ${t.nodes.length} time${t.nodes.length === 1 ? '' : 's'}`;
    label.appendChild(count);
    const solo = document.createElement('button');
    solo.type = 'button';
    solo.className = 'solo';
    solo.textContent = 'SHOW ONLY';
    solo.title = `${t.label} on its own: the suite's file, nothing else`;
    solo.classList.toggle('lit', soloKey === t.key);
    solo.addEventListener('click', () => (soloKey === t.key ? showAll() : showOnly(t)));
    row.append(label, solo);
    li.appendChild(row);
    return li;
  }

  function paint() {
    const tree = $('holos-tree'), list = $('holos-types');
    tree.textContent = '';
    nodes.forEach(n => tree.appendChild(treeRow(n)));
    list.textContent = '';
    types.forEach(t => list.appendChild(typeRow(t)));
    list.previousElementSibling.hidden = !types.length;
    list.previousElementSibling.previousElementSibling.hidden = !types.length;
    $('holos-all').hidden = !soloKey;
    $('holos-open').classList.toggle('lit', !$('holos').hidden);
    document.body.dataset.holoSolo = soloKey ? (types.find(t => t.key === soloKey) || {}).label || '' : '';
  }

  // ── SHOW ONLY / SHOW ALL ───────────────────────────────────────────────
  function showOnly(t) {
    const v = V();
    const n = t.nodes[0];
    const chain = [];
    for (let p = n; p; p = p.parent) chain.push(p.holo);
    let built = soloBuilt.get(t.key);
    if (!built) {
      try {
        built = window.DraftHouseMesh.buildAlone(v.state.saved, chain);
      } catch (e) {
        if (typeof console !== 'undefined') console.warn(`suite ${t.label} could not be built`, e);
        v.setStatus(`${t.label} could not be built on its own.`, true);
        return;
      }
      soloBuilt.set(t.key, built);
    }
    if (!built.faces.length) { v.setStatus(`${t.label} has nothing to show in 3D.`, true); return; }
    if (!soloKey) soloCamera = v.state.camera;
    soloKey = t.key;
    v.state.solo = built;
    v.useFaces();
    // LOOKING DOWN INTO IT (jb, 6 Dec 2026, "can the position of the SHOW
    // ONLY show this angle"): high over the suite's front, tipped well down
    // so every room shows over the open-topped walls, framed on the suite.
    v.fit(SOLO_VIEW);
    v.setStatus(`${t.label} on its own (placed ${t.nodes.length} time${t.nodes.length === 1 ? '' : 's'}). SHOW ALL goes back.`);
    paint();
  }

  function showAll() {
    const v = V();
    if (!soloKey) return;
    soloKey = null;
    v.state.solo = null;
    v.useFaces();
    if (soloCamera) { v.state.camera = soloCamera; v.redraw(); }
    soloCamera = null;
    v.setStatus(`${v.state.name}: the whole drawing.`);
    paint();
  }

  function allOn() {
    offPaths.clear();
    offTypes.clear();
    paint();
    recompute();
  }

  // ── A FILE OPENED ──────────────────────────────────────────────────────
  function loaded() {
    const v = V();
    offPaths.clear(); offTypes.clear(); opened.clear(); soloBuilt.clear();
    soloKey = null; soloCamera = null;
    present = new Set();
    ((v.state.whole && v.state.whole.faces) || []).forEach(f => { if (f.hologram) present.add(f.hologram); });
    const { top, map } = treeOf(v.state.saved);
    nodes = prune(top);
    byPath = map;
    types = typesOf(map);
    const any = nodes.length > 0;
    $('holos-group').hidden = !any;
    if (!any) v.closePanel('holos');
    document.body.dataset.holograms = String(present.size);
    paint();
  }

  function wire() {
    $('holos-open').addEventListener('click', () => {
      const panel = $('holos');
      V().closeOthers('holos');
      panel.hidden = !panel.hidden;
      paint();
    });
    $('holos-close').addEventListener('click', () => { V().closePanel('holos'); paint(); });
    $('holos-reset').addEventListener('click', allOn);
    $('holos-all').addEventListener('click', showAll);
    window.addEventListener('draft-viewer-loaded', loaded);
  }

  wire();
  window.DraftViewerHolograms = Object.freeze({
    loaded, showAll, allOn,
    showOnly: label => { const t = types.find(x => x.label === label); if (t) showOnly(t); return !!t; },
    types: () => types.map(t => ({ label: t.label, count: t.nodes.length })),
    tree: () => nodes.map(function out(n) { return { path: n.path, name: n.name, suite: n.suite, children: n.children.map(out) }; }),
  });
})();
