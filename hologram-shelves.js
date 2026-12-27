// THE SUITES OF A COMPILED PLAN, EACH ON A SHELF OF ITS OWN (jb, 24 Dec 2026):
// "show all the 'holograms' loaded up into the shelfs when the file is opened
// so the user can edit them all easily by going into each shelf and saving
// them will update the upper level 'shell plans' and the highest level
// 'compiled plan'" -- "this way the user won't need to worry about his other
// file it will all be within one file".
//
// THE PLAN'S OWN COPY IS THE ONLY ONE KEPT. `expand` puts each suite type on a
// shelf as the file is read; `collapse` takes the shelves off again as it is
// written, putting what was changed on them into every copy of the type. So
// nothing is stored twice, a shelf cannot fall behind its suite, and every
// other page reads the file as it always has.
//
// WHAT WAS NOT TOUCHED GOES BACK AS IT WAS, the very record: opening a file
// settles small things (a fixture's half inch, a toilet's box), and a suite
// nobody edited must not change because it was looked at. Ids are the suite's
// own again on the way back, so whatever names them still finds them.
//
// A TYPE is a suite by its name inside its own building: PHASE 1's 1BD is not
// PHASE 2's. Two that share a name and are drawn differently are two types.
(function () {
  'use strict';

  // What a shelf takes from a suite: the PLAN of the one floor it is drawn on.
  // The rest (underlays, layout, other views) stays in the suite untouched.
  const LISTS = ['walls', 'lines', 'floors', 'shapes', 'outlines', 'surfaceOpenings', 'dimensions',
    'columns', 'beams', 'fenestrations', 'fixtures', 'stairs', 'notes', 'roomTags', 'electricDevices', 'railings'];
  // Written by MODEL whether or not the file had them (part 17's serializer).
  const ALWAYS = new Set(['walls', 'lines', 'floors', 'dimensions', 'beams', 'columns', 'shapes', 'fixtures', 'roomTags']);
  const COUNTERS = ['nextDrawingItemId', 'nextDimensionId', 'nextRoomTagId'];
  const MAX_DEPTH = 4;
  const listOf = value => (Array.isArray(value) ? value : []);
  const clone = value => JSON.parse(JSON.stringify(value));
  const format = () => window.DraftDrawingFormat;

  // The same drawing whatever its id counter says: a save moves that by itself.
  const keyOf = source => {
    const { nextDrawingItemId, ...drawn } = source;
    return JSON.stringify(drawn);
  };
  // What of a suite's floor goes on its shelf: the plan, and its BALCONIES
  // (jb, 25 Dec 2026), whose deck and guards are filed on the floor layout.
  const onShelf = (list, item) => (item.view || 'plan') === 'plan'
    || (item.view === 'floor' && (list === 'railings' || (list === 'floors' && item.deck === true)));
  const planLevelOf = source => {
    const ids = new Set(listOf(source.walls).filter(w => w && (w.view || 'plan') === 'plan').map(w => Number(w.levelId)));
    return ids.size === 1 ? [...ids][0] : null;
  };
  // A SUITE: one floor of walls, no roof and no drawing inside it. A building
  // of several floors does not fit on a shelf, which is flat.
  const isType = holo => {
    const source = holo?.source;
    if (!source || typeof source !== 'object') return false;
    return holo.mode !== 'shell' && (holo.mode === 'suite' || Boolean(format()?.suiteKind?.(source.suiteKind)))
      && !listOf(source.holograms).length && !listOf(source.roofs).length && planLevelOf(source) != null;
  };
  const pathOf = (path, holo) => `${path}/${String(holo?.name || holo?.id || '')}`;
  const eachType = (list, visit, path = '', depth = 0) => listOf(list).forEach(holo => {
    if (!holo?.source) return;
    const at = pathOf(path, holo);
    if (isType(holo)) visit(holo, at, path);
    else if (depth < MAX_DEPTH) eachType(holo.source.holograms, visit, at, depth + 1);
  });

  // EVERY ID A RECORD NAMES, by `map`: its own, and any reference to another
  // item. Text ids are matched whole wherever they stand; a number is an id
  // only under a key that says so, or 12 the width would be 12 the beam.
  const NOT_ITEMS = new Set(['levelId', 'shelfId', 'groupId', 'sourceLevelId', 'viewportId']);
  const renamed = (value, map, key = '') => {
    if (Array.isArray(value)) return value.map(item => renamed(item, map, key));
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renamed(v, map, k)]));
    }
    if (typeof value === 'string') return map.has(value) ? map.get(value) : value;
    if (typeof value === 'number' && /Id$/.test(key) && !NOT_ITEMS.has(key) && map.has(value)) return map.get(value);
    return value;
  };
  // A NUMBER IS ONLY UNIQUE IN ITS OWN LIST: dimension 5 and room tag 5 are two
  // things, so an item's own id is set by its list and never by `renamed`.
  const withIds = (item, id, refs) => ({ ...renamed(item, refs), id });

  const shelfIdOf = link => -link.shelfId;
  const ownedBy = (drawing, link) => Object.fromEntries(LISTS.map(list => [list,
    new Map(listOf(drawing[list]).filter(item => item && Number(item.levelId) === shelfIdOf(link))
      .map(item => [item.id, item]))]));
  // What stands on the shelf, as text by list and id. An OUTLINE drawn on a
  // shelf is a master in boneyardOutlines, not an item of the shelf's level.
  const mastersOn = (drawing, link) => listOf(drawing.boneyardOutlines)
    .filter(m => m && Number(m.shelfId) === link.shelfId && listOf(m.points).length > 1);
  const textOf = (drawing, link) => {
    const out = {};
    Object.entries(ownedBy(drawing, link)).forEach(([list, items]) => {
      items.forEach((item, id) => { out[`${list}:${id}`] = JSON.stringify(item); });
    });
    mastersOn(drawing, link).forEach(m => { out[`master:${m.id}`] = JSON.stringify(m); });
    return out;
  };
  // Only what the shelves hold, as the file would write it: the plan round
  // them can be megabytes, and this is asked on every version kept.
  const shelvesOf = (serialized, links) => {
    const owners = new Set(links.list.map(shelfIdOf));
    return JSON.parse(JSON.stringify({
      ...Object.fromEntries(LISTS.map(list => [list,
        listOf(serialized[list]).filter(item => item && owners.has(Number(item.levelId)))])),
      boneyardOutlines: listOf(serialized.boneyardOutlines).filter(m => m && owners.has(-Number(m.shelfId))),
      wallTypes: listOf(serialized.wallTypes),
    }));
  };
  const sameText = (a, b) => {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => a[k] === b[k]);
  };

  // ── ON THE WAY IN ────────────────────────────────────────────────────
  // Returns { parsed, links }. `parsed` is untouched when there is no suite to
  // put on a shelf, so a drawing without one is read exactly as before.
  const expand = parsed => {
    const none = { parsed, links: null };
    const F = format();
    // A SITE PLAN and a DETAILS LIBRARY have shelves of their own meaning or none;
    // CLASSIC drafting is an ordinary plan (jb's compiled plan is one).
    if (!parsed || !F || ['site', 'details'].includes(F.standalone(parsed.standalone)) || F.suiteKind(parsed.suiteKind) || F.shelfKind(parsed.shelfKind)) return none;
    const types = [];
    const seen = new Map();
    eachType(F.holograms(parsed.holograms), (holo, path, parent) => {
      const key = keyOf(holo.source);
      if (seen.has(`${path}\n${key}`)) return;
      seen.set(`${path}\n${key}`, true);
      types.push({ holo, path, parent, key });
    });
    if (!types.length) return none;

    const before = Object.fromEntries(COUNTERS.concat('nextBoneyardShelfId', 'activeBoneyardShelfId')
      .map(k => [k, parsed[k]]));
    const out = { ...parsed };
    LISTS.forEach(list => { if (Array.isArray(parsed[list])) out[list] = [...parsed[list]]; });
    const shelves = F.boneyardShelves(parsed.boneyardShelves);
    const madeShelves = [];
    // THE COUNTERS START PAST EVERY ID IN USE, the plan's and each other's.
    const nextFree = (list, counter) => Math.max(1, Number.isInteger(parsed[counter]) ? parsed[counter] : 1,
      ...listOf(parsed[list]).map(item => (Number.isInteger(item?.id) ? item.id + 1 : 1)));
    let nextText = nextFree('', 'nextDrawingItemId');
    const nextNumber = {};
    const numberFor = list => {
      if (nextNumber[list] == null) {
        nextNumber[list] = nextFree(list, list === 'dimensions' ? 'nextDimensionId' : list === 'roomTags' ? 'nextRoomTagId' : '');
      }
      nextNumber[list] += 1;
      return nextNumber[list] - 1;
    };
    let nextShelf = Math.max(2, Number.isInteger(parsed.nextBoneyardShelfId) ? parsed.nextBoneyardShelfId : 1,
      ...shelves.map(s => s.id + 1));
    const count = name => types.filter(t => t.holo.name === name).length;
    const links = types.map(({ holo, path, parent, key }) => {
      const { source } = holo;
      const link = { shelfId: nextShelf, path, name: String(holo.name || 'SUITE').toUpperCase(),
        parent: parent.split('/').pop(), floorId: planLevelOf(source), states: new Map(), last: null };
      nextShelf += 1;
      // ONE NAME IN TWO BUILDINGS says which building, on the shelf.
      if (link.parent && count(holo.name) > 1) link.name = `${link.parent.toUpperCase()} ${link.name}`;
      // HE MAY KEEP A SHELF OF HIS OWN BY THAT NAME, which is another thing.
      if (shelves.some(s => s.name === link.name)) link.name += ' (IN PLAN)';
      const taken = LISTS.flatMap(list => listOf(source[list])
        .filter(item => item && item.id != null && Number(item.levelId) === link.floorId && onShelf(list, item))
        .map(item => ({ list, item })));
      const refs = new Map();
      const ids = new Map();   // `list:shelf id` -> the suite's own id
      const placed = taken.map(({ list, item }) => {
        const id = typeof item.id === 'number' ? numberFor(list)
          : `${String(item.id).replace(/-?\d*$/, '') || 'item'}-${nextText++}`;
        ids.set(`${list}:${id}`, item.id);
        if (typeof item.id === 'string' || list === 'beams' || list === 'columns') refs.set(item.id, id);
        return { list, item, id };
      });
      placed.forEach(({ list, item, id }) => {
        out[list] = listOf(out[list]);
        out[list].push({ ...withIds(clone(item), id, refs), levelId: shelfIdOf(link) });
      });
      link.first = { key, source, ids };
      madeShelves.push({ id: link.shelfId, name: link.name });
      return link;
    });
    out.boneyardShelves = [...shelves, ...madeShelves];
    out.nextBoneyardShelfId = nextShelf;
    out.nextDrawingItemId = nextText;
    if (nextNumber.dimensions != null) out.nextDimensionId = nextNumber.dimensions;
    if (nextNumber.roomTags != null) out.nextRoomTagId = nextNumber.roomTags;
    return { parsed: out, links: { list: links, before,
      hadShelves: parsed.boneyardShelves !== undefined, hadLists: new Set(LISTS.filter(l => parsed[l] !== undefined)),
      set: Object.fromEntries(COUNTERS.concat('nextBoneyardShelfId').map(k => [k, out[k]])) } };
  };

  // THE SHELVES AS THEY STAND ONCE THE FILE IS OPEN, everything opening does to
  // a drawing already done: from here on, a difference is the drafter's.
  const settle = (serialized, links) => {
    if (!links) return;
    const now = shelvesOf(serialized, links);
    links.list.forEach(link => {
      const { key, source, ids } = link.first;
      link.last = { source, ids, text: textOf(now, link) };
      link.states.set(key, link.last);
    });
  };

  // ── ON THE WAY BACK ──────────────────────────────────────────────────
  // The suite with what the shelf says now, from the state it was last in.
  const rebuilt = (now, link, state, text) => {
    const { source } = state;
    const out = { ...source };
    const back = new Map();       // shelf id -> suite id, for the references
    const ids = new Map(state.ids);
    const items = ownedBy(now, link);
    let nextText = Math.max(1, Number.isInteger(source.nextDrawingItemId) ? source.nextDrawingItemId : 1,
      ...LISTS.flatMap(list => listOf(source[list]).map(item => Number(/(\d+)$/.exec(String(item?.id))?.[1] || 0) + 1)));
    LISTS.forEach(list => items[list].forEach((item, id) => {
      const at = `${list}:${id}`;
      if (!ids.has(at)) {
        ids.set(at, typeof id === 'number'
          ? Math.max(0, ...listOf(source[list]).map(i => (Number.isInteger(i?.id) ? i.id : 0)),
            ...[...ids].filter(([k, v]) => k.startsWith(`${list}:`) && Number.isInteger(v)).map(([, v]) => v)) + 1
          : `${String(id).replace(/-?\d*$/, '') || 'item'}-${nextText++}`);
      }
      if (typeof id === 'string' || list === 'beams' || list === 'columns') back.set(id, ids.get(at));
    }));
    LISTS.forEach(list => {
      const mine = new Map([...items[list]].map(([id, item]) => [ids.get(`${list}:${id}`), { id, item }]));
      const shelved = new Map([...state.ids].filter(([k]) => k.startsWith(`${list}:`)).map(([k, v]) => [v, k]));
      const kept = listOf(source[list]).flatMap(raw => {
        const at = raw && raw.id != null ? shelved.get(raw.id) : null;
        // Never on the shelf, or refused by the reader on its way there.
        if (!at || !(at in state.text)) return [raw];
        const here = mine.get(raw.id);
        if (!here) return [];                              // deleted on the shelf
        mine.delete(raw.id);
        return [state.text[at] === text[at] ? raw : { ...withIds(here.item, raw.id, back), levelId: link.floorId }];
      });
      mine.forEach(({ item }, id) => kept.push({ ...withIds(item, id, back), levelId: link.floorId }));
      if (kept.length || source[list] !== undefined) out[list] = kept;
    });
    // AN OUTLINE DRAWN ON THE SHELF goes in as SAVE SHELF writes one.
    mastersOn(now, link).forEach(m => {
      const made = `master-${m.id}`;
      out.outlines = listOf(out.outlines).filter(o => String(o?.masterId ?? '') !== made);
      out.outlines.push({ id: `outline-${nextText++}`, masterId: made, levelId: link.floorId,
        garage: m.garage === true, open: m.open === true, detached: m.detached === true, foundation: m.foundation || null,
        points: m.points.map(pt => ({ x: pt.x, y: 0, z: pt.z, bulge: pt.bulge || 0 })), overriddenSrcIds: [] });
    });
    // A WALL TYPE MADE HERE and used on the shelf goes with the suite.
    const used = new Set(listOf(out.walls).map(w => w?.wallType));
    const have = new Set(listOf(source.wallTypes).map(t => t?.id));
    const made = listOf(now.wallTypes).filter(t => t && used.has(t.id) && !have.has(t.id));
    if (made.length) out.wallTypes = [...listOf(source.wallTypes), ...made];
    out.nextDrawingItemId = nextText;
    return { source: clone(out), ids };
  };
  // Every changed shelf put into every copy of its type. Returns the new list
  // of holograms (the same objects where nothing changed) and what changed.
  const update = (now, holograms, links) => {
    const texts = new Map(links.list.map(link => [link, textOf(now, link)]));
    const made = new Map();
    const done = new Map(links.list.map(link => [link, { link, copies: 0, found: false, emptied: false }]));
    const walk = (list, path, depth) => {
      let any = false;
      const out = listOf(list).map(holo => {
        if (!holo?.source) return holo;
        const at = pathOf(path, holo);
        if (isType(holo)) {
          const mine = links.list.filter(link => link.path === at);
          if (!mine.length) return holo;
          const key = keyOf(holo.source);
          const link = mine.find(l => l.states.has(key));
          if (!link) return holo;
          const say = done.get(link);
          say.found = true;
          const state = link.states.get(key);
          const text = texts.get(link);
          if (sameText(state.text, text)) return holo;
          // A SHELF WITH NO WALLS LEFT IS NOT A SUITE: the plan keeps the one it has.
          if (!Object.keys(text).some(k => k.startsWith('walls:'))) { say.emptied = true; return holo; }
          const cache = `${links.list.indexOf(link)}\n${key}`;
          if (!made.has(cache)) made.set(cache, { link, text, ...rebuilt(now, link, state, text) });
          say.copies += 1;
          any = true;
          return { ...holo, source: made.get(cache).source };
        }
        if (depth >= MAX_DEPTH || !listOf(holo.source.holograms).length) return holo;
        const inner = walk(holo.source.holograms, at, depth + 1);
        if (!inner.any) return holo;
        any = true;
        return { ...holo, source: { ...holo.source, holograms: inner.out } };
      });
      return { out, any };
    };
    const { out, any } = walk(holograms, '', 0);
    return { holograms: out, any, made: [...made.values()], done: [...done.values()] };
  };
  // What the plan on screen takes, once: the caller puts `holograms` in, and
  // the shelves are up to date with their suites from here.
  const apply = (serialized, links) => {
    const got = update(shelvesOf(serialized, links), serialized.holograms, links);
    got.made.forEach(({ link, text, source, ids }) => {
      link.last = { source, ids, text };
      link.states.set(keyOf(source), link.last);
    });
    return got;
  };
  // The file: every copy up to date, and the shelves that are only a way in to
  // a suite left out of it. ONE THAT WAS CHANGED AND WHOSE SUITE IS GONE from
  // the plan is the drafter's work with nowhere else to be, so it stays.
  const collapse = (serialized, links) => {
    if (!links) return serialized;
    const now = shelvesOf(serialized, links);
    const got = update(now, serialized.holograms, links);
    const gone = new Set(got.done.filter(({ link, found }) => found
      || !link.last || sameText(link.last.text, textOf(now, link))).map(d => d.link.shelfId));
    const out = { ...serialized };
    if (serialized.holograms !== undefined) out.holograms = got.holograms;
    const owners = new Set([...gone].map(id => -id));
    Object.keys(serialized).forEach(key => {
      const list = serialized[key];
      if (!Array.isArray(list) || key === 'boneyardShelves' || key === 'holograms' || key === 'levels') return;
      const rest = list.filter(item => !(item && typeof item === 'object'
        && (owners.has(Number(item.levelId)) || (key === 'boneyardOutlines' && gone.has(Number(item.shelfId))))));
      if (rest.length !== list.length) out[key] = rest;
      if (!rest.length && LISTS.includes(key) && !ALWAYS.has(key) && !links.hadLists.has(key)) delete out[key];
    });
    const shelves = listOf(serialized.boneyardShelves).filter(shelf => !gone.has(Number(shelf?.id)));
    out.boneyardShelves = shelves;
    // KEY FOR KEY AS IT CAME IN where nothing was added: a counter the shelves
    // moved goes back, and a file with no shelf of its own gets none.
    const put = (key, value) => { if (value === undefined) delete out[key]; else out[key] = value; };
    Object.entries(links.set).forEach(([key, value]) => { if (out[key] === value) put(key, links.before[key]); });
    if (gone.has(Number(out.activeBoneyardShelfId))) put('activeBoneyardShelfId', links.before.activeBoneyardShelfId);
    if (!links.hadShelves && shelves.length <= 1 && (!shelves.length || (shelves[0].id === 1 && shelves[0].name === 'SHELF 1'))) {
      delete out.boneyardShelves;
    }
    return out;
  };
  const linkOf = (links, shelfId) => links?.list.find(link => link.shelfId === Number(shelfId)) || null;

  // The shelf of a hologram standing right on the plan.
  const linkFor = (links, holo) => (links && isType(holo) ? links.list.find(link => link.path === pathOf('', holo)
    && link.states.has(keyOf(holo.source))) : null) || null;

  // The shelves this plan gave a file standing right on it, by the file's name,
  // whatever its drawing says now: a REFRESH changes the drawing under them.
  const linksNamed = (links, name) => (links ? links.list.filter(link => link.path === pathOf('', { name })) : []);

  // Shelves still up by a file's name, its own or `(IN PLAN)`.
  const shelvesLike = (shelves, name) => {
    const word = String(name || '').toUpperCase();
    return listOf(shelves).filter(s => [word, `${word} (IN PLAN)`].includes(String(s?.name || '').toUpperCase()));
  };

  // THE SUITES OF A SAVED FILE, for the sheets (jb, 24 Dec 2026: "have a
  // section where each SHELF can be brought into a viewport?"). MODEL shows
  // each on a shelf and takes the shelves off again as it writes the file, so
  // LAYOUT finds them here: the same types `expand` makes shelves of, each by
  // a key that finds it again after it has been changed.
  const suitesOf = parsed => {
    const F = format();
    if (!parsed || !F || ['site', 'details'].includes(F.standalone(parsed.standalone))) return [];
    const seen = new Set();
    const count = new Map();
    const out = [];
    eachType(F.holograms(parsed.holograms), (holo, path, parent) => {
      const drawn = `${path}\n${keyOf(holo.source)}`;
      if (seen.has(drawn)) return;
      seen.add(drawn);
      const n = (count.get(path) || 0) + 1;
      count.set(path, n);
      const inside = parent.split('/').filter(Boolean).pop();
      const name = String(holo.name || 'SUITE').replace(/\.draft$/i, '').toUpperCase();
      out.push({ key: n > 1 ? `${path}#${n}` : path, levelId: planLevelOf(holo.source), source: holo.source,
        name: `${name}${n > 1 ? ` (${n})` : ''}${inside ? ` · ${inside.toUpperCase()}` : ''}` });
    });
    return out;
  };

  window.DraftHologramShelves = Object.freeze({ suitesOf, expand, settle, apply, collapse, linkOf, linkFor, linksNamed, shelvesLike });
})();
