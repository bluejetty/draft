// COPY A FLOOR UP (jb, 2 Jan 2027: "+add floors" and ask how many; "make it
// able to draw one floor and copy all the way up").
//
// A SAVED DRAWING IN, A SAVED DRAWING OUT: the plain records a file holds, so
// nothing here knows about pooled corners, undo or a canvas. MODEL.html's
// + ADD card (model/42-add-floors.js) hands it the drawing as SAVE writes it
// and opens what comes back.
//
// WHAT A COPY IS: every record standing on the floor, with an id of its own,
// and every record it names re-pointed at the copy -- a window at its own
// floor's wall, a stair's well at its own stair. What it names that is NOT
// on the floor is left alone. Roofs are not copied: they move up to bear on
// the new top floor. Sections and underlays are not copied either.
if (!window.DraftFloorCopy) {
(() => {
  const ROOF_LEVEL_ID = 7, CEILING_LEVEL_ID = 6;
  const MAX_FLOORS = 10;
  // What stands on a floor. MODEL's LEVEL_OWNED_COLLECTIONS less `roofs` and
  // `underlays`, with the newer records that name a floor too.
  const LISTS = Object.freeze(['lines', 'walls', 'floors', 'shapes', 'outlines',
    'surfaceOpenings', 'dimensions', 'columns', 'beams', 'fenestrations', 'fixtures',
    'stairs', 'notes', 'roomTags', 'electricDevices', 'railings', 'deckStairs']);
  // BY FLOOR, KEYED BY ITS ID or by `id|view`.
  const KEYED = Object.freeze(['levelAssemblies', 'autoDimPointsOff', 'autoDimPiecesOff', 'autoDimRowsOff']);
  // AN ID UNDER THESE NAMES IS NOT A RECORD ON THE FLOOR.
  const NOT_ITEMS = new Set(['levelId', 'shelfId', 'sourceLevelId', 'pullLevelId', 'groupId', 'masterId', 'srcId', 'finishId']);
  const listOf = v => (Array.isArray(v) ? v : []);
  const clone = v => JSON.parse(JSON.stringify(v));
  const round = n => Math.round(n * 10000) / 10000;

  const ordinal = n => {
    const t = n % 100, u = n % 10;
    return `${n}${t >= 11 && t <= 13 ? 'TH' : u === 1 ? 'ST' : u === 2 ? 'ND' : u === 3 ? 'RD' : 'TH'}`;
  };

  // A NUMBER IS ONLY UNIQUE IN ITS OWN LIST: a stair and a dimension may both
  // be 5. Text ids (`wall-12`) are matched wherever they stand; a number only
  // under the key that says which list it is from.
  const NUMBER_KEYS = Object.freeze({ stairId: 'stairs', stairIds: 'stairs', tagId: 'roomTags', beamId: 'beams',
    columnId: 'columns', openingId: 'surfaceOpenings' });
  const repointed = (value, text, numbers, key = '') => {
    if (Array.isArray(value)) return value.map(v => repointed(v, text, numbers, key));
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, repointed(v, text, numbers, k)]));
    }
    if (NOT_ITEMS.has(key)) return value;
    if (typeof value === 'string') return text.has(value) ? text.get(value) : value;
    if (typeof value === 'number' && NUMBER_KEYS[key]) {
      const map = numbers[NUMBER_KEYS[key]];
      return map && map.has(value) ? map.get(value) : value;
    }
    return value;
  };

  // WHAT THE GROUND FLOOR HAS THAT A FLOOR OVER IT DOES NOT: the garage (its
  // walls, slab, outline and door), decks with their stairs and guards, and
  // the posts and beams filed on its floor layout, which stand in the
  // basement. A detached building is the ground's too.
  // AND THE DOORS OUT: a front door on the 3rd floor opens on nothing. An
  // outside wall is one with the house's floor on one side of it only; where
  // the floor has no ring to ask, the door is copied.
  const inRing = (ring, x, z) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const a = ring[i], b = ring[j];
      if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  const OUTSIDE_LOOK_FT = 1.25;
  const outsideWalls = (out, fromId) => {
    const rings = listOf(out.floors).filter(f => f && Number(f.levelId) === Number(fromId) && !f.garage && !f.deck
      && listOf(f.points).length >= 3).map(f => f.points);
    const covered = (x, z) => rings.some(r => inRing(r, x, z));
    return new Set(!rings.length ? [] : listOf(out.walls).filter(w => w?.start && w.end && Number(w.levelId) === Number(fromId)).filter(w => {
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, len = Math.hypot(dx, dz) || 1;
      const x = (w.start.x + w.end.x) / 2, z = (w.start.z + w.end.z) / 2;
      const nx = -dz / len * OUTSIDE_LOOK_FT, nz = dx / len * OUTSIDE_LOOK_FT;
      return covered(x + nx, z + nz) !== covered(x - nx, z - nz);
    }).map(w => String(w.id)));
  };
  const groundOnly = (out, fromId) => {
    const outside = outsideWalls(out, fromId);
    const skip = new Set();
    const decks = new Set(listOf(out.floors).filter(f => f?.deck === true).map(f => String(f.id)));
    listOf(out.walls).forEach(w => { if (w && w.body && w.body !== 'house') skip.add(String(w.id)); });
    return (list, item) => {
      if (list === 'walls') return skip.has(String(item.id));
      if (item.wallId != null && skip.has(String(item.wallId))) return true;
      if (list === 'fenestrations' && item.type === 'door' && outside.has(String(item.wallId))) return true;
      if (item.garage || item.detached || item.deck) return true;
      if (list === 'deckStairs' || (item.deckId != null && decks.has(String(item.deckId)))) return true;
      if (list === 'surfaceOpenings') return decks.has(String(item.hostId));
      // A GUARD STANDS ON THE DECK, filed on the floor layout.
      return ['railings', 'beams', 'columns'].includes(list) && item.view === 'floor';
    };
  };

  // ONE FLOOR'S RECORDS, AGAIN, ON `toId`. Changes `out` in place. `ground`:
  // the floor copied is the house's lowest (groundOnly above).
  const stamp = (out, fromId, toId, { ground = false } = {}) => {
    const stays = ground ? groundOnly(out, fromId) : () => false;
    const text = new Map(), numbers = {}, taken = [];
    let nextText = Math.max(1, Number(out.nextDrawingItemId) || 1,
      ...LISTS.flatMap(list => listOf(out[list]).map(i => Number(/-(\d+)$/.exec(String(i?.id))?.[1] || 0) + 1)));
    LISTS.forEach(list => {
      let nextNumber = null;
      const mine = new Map();
      listOf(out[list]).forEach(item => {
        if (!item || Number(item.levelId) !== Number(fromId) || stays(list, item)) return;
        let id;
        if (typeof item.id === 'number') {
          if (nextNumber == null) {
            nextNumber = listOf(out[list]).reduce((top, i) => Math.max(top, Number(i?.id) || 0), 0) + 1;
            if (list === 'dimensions') nextNumber = Math.max(nextNumber, Number(out.nextDimensionId) || 1);
            if (list === 'roomTags') nextNumber = Math.max(nextNumber, Number(out.nextRoomTagId) || 1);
          }
          id = nextNumber++;
          mine.set(item.id, id);
        } else {
          id = `${String(item.id).replace(/-?\d*$/, '') || 'item'}-${nextText++}`;
          text.set(String(item.id), id);
        }
        taken.push({ list, item, id });
      });
      numbers[list] = mine;
      if (nextNumber != null && list === 'dimensions') out.nextDimensionId = nextNumber;
      if (nextNumber != null && list === 'roomTags') out.nextRoomTagId = nextNumber;
    });
    taken.forEach(({ list, item, id }) => {
      const copy = { ...repointed(clone(item), text, numbers), id, levelId: toId };
      // A SLAB IS ON THE GROUND: over it, the same floor is a framed one.
      if (list === 'floors' && copy.structure === 'slab') {
        ['slopeInPerFt', 'thickenedEdge', 'thickness'].forEach(k => delete copy[k]);
        copy.structure = 'floor';
      }
      // THE BASEMENT FLIGHT'S WIDER LEGS are an order to the flights over it.
      if (list === 'stairs' && ground) delete copy.extLegs;
      out[list].push(copy);
    });
    // WHAT WAS HELD TOGETHER IS HELD TOGETHER: a group whose members are all
    // on this floor is made again there. One that spans floors is not.
    const made = new Map(taken.map(({ list, item, id }) => [`${list}:${item.id}`, id]));
    const LIST_OF = { wall: 'walls', line: 'lines', floor: 'floors', shape: 'shapes', outline: 'outlines',
      hole: 'surfaceOpenings', dimension: 'dimensions', column: 'columns', beam: 'beams', fenestration: 'fenestrations',
      fixture: 'fixtures', stair: 'stairs', note: 'notes', roomtag: 'roomTags', electric: 'electricDevices',
      railing: 'railings', deckstair: 'deckStairs' };
    let nextGroup = Math.max(1, Number(out.nextGroupId) || 1, ...listOf(out.groups).map(g => (Number(g?.id) || 0) + 1));
    listOf(out.groups).slice().forEach(group => {
      const members = listOf(group?.members).map(m => {
        const id = made.get(`${LIST_OF[m?.type]}:${m?.id}`);
        return id == null ? null : { ...m, id };
      });
      if (members.length < 2 || members.some(m => !m)) return;
      out.groups.push({ ...clone(group), id: nextGroup++, members });
      out.nextGroupId = nextGroup;
    });
    out.nextDrawingItemId = nextText;
    KEYED.forEach(key => {
      const table = out[key];
      if (!table || typeof table !== 'object') return;
      Object.keys(table).forEach(k => {
        const [id, view] = k.split('|');
        if (Number(id) === Number(fromId)) table[view == null ? String(toId) : `${toId}|${view}`] = clone(table[k]);
      });
    });
    return taken.length;
  };

  // THE FLOORS A BUILDING IS STACKED OF, top down: not the FOUNDATION, the
  // half levels (ENTRY, OVER GARAGE), CEILING, ROOF or SITE.
  const NOT_STOREYS = new Set([1, 2, 4, CEILING_LEVEL_ID, ROOF_LEVEL_ID, 8]);
  const storeys = drawing => listOf(drawing?.levels)
    .filter(l => Number(l?.id) > 0 && !NOT_STOREYS.has(Number(l.id)));
  const built = (drawing, id) => listOf(drawing?.walls)
    .some(w => w && Number(w.levelId) === Number(id) && (w.view || 'plan') === 'plan');
  // THE FLOOR THAT IS COPIED: the highest one with walls on it. Null if none.
  const sourceOf = drawing => storeys(drawing).find(l => built(drawing, l.id)) || null;

  // `count` MORE FLOORS, `stepFt` APART.
  //   copy   true: each holds what the top built floor holds. false: empty
  //   names  what each new one is called, lowest first
  //   firstElev  the first new one's height, when the drafter typed it
  // COPYING FILLS AN EMPTY FLOOR FIRST: a bungalow's file already has a 2ND FL
  // with nothing on it, and that is where its main floor goes up to.
  // Returns { drawing, ids, copied, ground, from }. The drawing handed in is unchanged.
  const addFloors = (saved, { count = 1, stepFt, copy = true, names = [], firstElev = null } = {}) => {
    const out = clone(saved);
    const levels = listOf(out.levels);
    const all = storeys(out);
    const source = copy ? sourceOf(out) : null;
    const top = all[0];
    if (!top || (copy && !source) || !(Number(stepFt) > 0)) return null;
    const n = Math.min(MAX_FLOORS, Math.max(1, Math.round(Number(count) || 1)));
    const empties = copy ? all.slice(0, all.indexOf(source)).reverse().slice(0, n) : [];
    const base = Number(top.elev) || 0;
    const first = Number.isFinite(firstElev) ? Number(firstElev) : base + Number(stepFt);
    // PAST EVERY ID THE PAGES KEEP FOR THEMSELVES (1 to 8) AND EVERY ONE USED.
    let id = Math.max(9, Number(out.nextLevelId) || 1, ...levels.map(l => (Number(l?.id) || 0) + 1));
    const made = [];
    for (let i = 0; i < n - empties.length; i += 1) {
      made.push({ id: id++, name: String(names[i] || `LEVEL ${i + 1}`).toUpperCase().trim(),
        elev: round(first + i * Number(stepFt)), visible: true });
    }
    if (made.length) {
      out.nextLevelId = id;
      // LEVELS ARE KEPT TOP DOWN: the new ones go over the top floor.
      levels.splice(levels.indexOf(top), 0, ...made.slice().reverse());
      const rise = made[made.length - 1].elev - base;
      if (copy) levels.forEach(l => {
        if ([ROOF_LEVEL_ID, CEILING_LEVEL_ID].includes(Number(l.id))) l.elev = round((Number(l.elev) || 0) + rise);
      });
    }
    const ids = [...empties.map(l => Number(l.id)), ...made.map(l => l.id)];
    let copied = 0;
    const ground = copy && all.indexOf(source) === all.length - 1;
    if (copy) {
      const fromId = Number(source.id);
      const topId = ids[ids.length - 1];
      ids.forEach(to => {
        // AN EMPTY FLOOR'S OWN OUTLINE goes: the copy brings one.
        LISTS.forEach(list => { if (Array.isArray(out[list])) out[list] = out[list].filter(i => Number(i?.levelId) !== to); });
        copied += stamp(out, fromId, to, { ground });
      });
      if (ground && out.buildType === 'bungalow') out.buildType = 'twoStorey';
      // THE ROOF GOES TO THE TOP. One put down on a lower floor (`drawnOn`),
      // or a garage's, stays where it is.
      listOf(out.roofs).forEach(roof => {
        if (!roof || roof.garage || roof.drawnOn != null) return;
        if (roof.sourceLevelId == null || Number(roof.sourceLevelId) === fromId) roof.sourceLevelId = topId;
      });
      // AN ELEVATOR THAT REACHED THE TOP FLOOR STILL DOES.
      const EL = window.DraftElevators;
      if (EL) {
        const order = EL.storeysOf(out.levels).map(l => Number(l.id));
        listOf(out.elevators).forEach(elev => {
          if (!EL.floorsOf(elev, saved.levels).includes(fromId)) return;
          const from = order.indexOf(Number(elev.levelId));
          if (from >= 0) elev.floors = Math.min(EL.LIMITS.floors[1], Math.max(Number(elev.floors) || 0, order.indexOf(topId) - from + 1));
        });
      }
    } else if (out.levelAssemblies?.[String(top.id)]) {
      made.forEach(l => { out.levelAssemblies[String(l.id)] = clone(out.levelAssemblies[String(top.id)]); });
    }
    return { drawing: out, ids, copied, ground, from: source ? Number(source.id) : null };
  };

  window.DraftFloorCopy = { MAX_FLOORS, LISTS, ordinal, storeys, sourceOf, stamp, addFloors };
})();
}
