// The FREE-BONE wallet (board #261, Phase 1) — the bone economy's first
// working piece. Every new browser starts with a few free bones, one more
// drips in every hour up to a ceiling, and pressing the red BUILD HOUSE
// bone spends one. Pure logic + localStorage, no DOM, no component state.
//
// HONOR SYSTEM, BY DESIGN: this is localStorage — incognito or a new
// browser is a fresh wallet, and anyone with devtools can edit the number.
// That is fine and intentional for the free testing phase; the office
// refill line while play-testing is simply
//   localStorage.setItem('draft-bone-wallet',
//     JSON.stringify({ balance: 99, lastDripAt: Date.now(), createdAt: Date.now() }))
// Signed in (account.js), the bones are the account's instead, counted by
// workers/accounts/worker.mjs, and this browser's own are left as they are
// until SIGN OUT. Do not add
// obfuscation or anti-tamper here — it would only complicate the tuning.
if (!window.DraftBoneWallet) {
(() => {
  // A BUILD VIDEO'S REPLAY (build-video.js) presses the bones the drafter
  // pressed; MAKE VIDEO's one bone already paid for all of them, so in the
  // replay's frame every price is covered and nothing is written.
  const REPLAY = (() => { try { return new URLSearchParams(location.search).get('replay') === '1'; } catch { return false; } })();
  const SEED_BONES = 3;                 // new-browser grant
  const DRIP_MS = 60 * 60 * 1000;       // one bone per hour
  const DRIP_CAP = 10;                  // free wallet ceiling
  // THE 25-BONE CEILING (jb, 11 Nov 2026: "go into the notepad and type
  // 25BONES on the first line, as long as it's typed in there first line
  // they get 25 BONES max"): the same hourly drip, a ceiling of 25 for as
  // long as page 1 of the NOTES pad (kept in localStorage under the pad's
  // own key by model/04, and in the .draft) carries the line 25BONES.
  // Take the line off and the ceiling is 10 again -- bones already above
  // it are kept (at or above the cap the clock parks; nothing is taken),
  // the drip just waits until a spend brings the wallet under 10.
  //
  // THE CODES SIT ON ANY OF THE FIRST FIVE LINES (jb, 28 Nov 2026: "lets
  // allow codes in positions line 1-5 so if the codes are within the first
  // 5 lines"), now there is more than one: 25BONES for the wallet, 3DBONES
  // for the 3D viewer's PROJECTS button (viewer/projects.js). A code is a
  // whole line, trimmed, capitals or not. Page 1 only; pages 2 to 5 are
  // just notes.
  const BIG_CAP = 25;
  const BONES_CODE = '25BONES';
  const PROJECTS_CODE = '3DBONES';
  const CODE_LINES = 5;
  const NOTES_KEY = 'draft.notepad';
  const padCodes = () => {
    try {
      return String(localStorage.getItem(NOTES_KEY) || '').split('\n').slice(0, CODE_LINES)
        .map(line => line.trim().toUpperCase()).filter(Boolean);
    } catch { return []; }
  };
  const padHas = code => padCodes().includes(String(code).trim().toUpperCase());
  // WHO SEES THE OWNER'S OWN TOOLS (ONLINE, BINDER, PROJECTS): the owner
  // signed in (account.js), or for now a 3DBONES line on the pad.
  const ownerTools = () => !!window.DraftAccount?.owner?.() || padHas(PROJECTS_CODE);
  // THE ACCOUNT'S BONES (26 Dec 2026), or null with nobody signed in.
  const purse = () => (REPLAY ? null : window.DraftAccount?.purse?.() || null);
  const capNow = () => purse()?.cap ?? (padHas(BONES_CODE) ? BIG_CAP : DRIP_CAP);
  // The spend registry — the growth point: elevation re-deals (#253)
  // register here later.
  // A BACKUP FILE BY EMAIL was 3 (Movie, 30 Oct: "charge them 3 bones per
  // email backup ... to slow them down a bit"). jb, 11 Nov 2026: "make a
  // save 1 bone and make the email save an additional bone" -- SAVE AS to
  // this computer is 1 (model/17-boot-save.js, LAYOUT.html; refused at 0,
  // jb's ruling, while the plain SAVE to this browser stays free) and the
  // BACKUP FILE email that follows it is 1 more (backup-email.js, spent only
  // once the mail has gone).
  // LAYOUT'S TWO PRINT PRESSES (board #168; jb, 11 Nov 2026: "make it 3
  // bones to print a PDF", "lets make a PDF 5 bones", then "make paper print
  // cost 2 bone"): PRINT, the browser's print window, is 2; SAVE PDF, the
  // file this page writes itself (pdf-writer.js), is 5. Each is taken once
  // the sheets are drawn and the window opens or the file is down, refused
  // at fewer.
  // SAVE DXF (AUTOCAD) is 15 (jb, 11 Nov 2026: "lets make it 5 bones to
  // convert to DXF" -- "no wait, lets make it 15"), taken as the ZIP goes
  // to the downloads folder. Above DRIP_CAP, so the free drip alone never
  // reaches it: a DXF waits on a bought wallet (the server ledger, #52).
  // A 3D EXPORT from the viewer (viewer/, jb, 25 Nov 2026: "cost 1 bone")
  // is 1 a file, taken once the file is written; turning the house round on
  // screen is free. A PRINT MODEL file (phase 6) was 1 too, now 5 (jb, 29
  // Nov 2026: "lets make it 15 for now" -- "actually lets just go 5 bones"),
  // taken the same way, once the file is written.
  // TAKE PHOTO in the viewer (jb, 28 Nov 2026: "make a photo 1 bone too")
  // is 1 a picture, taken once the picture is saved.
  // The REAL ESTATE PLAN's SAVE PDF (jb, 28 Nov 2026: "make the real estate
  // PDF 1 bone"; raised to 5, jb 5 Dec 2026: "i should make the SAVE PDF 5
  // bones. its more valuable"); its PRINT is CONSTRUCTION LAYOUT's printPackage.
  // Its SAVE JPG / SAVE PNG (jb, 6 Dec 2026: "SAVE JPG and SAVE PNG for 1
  // BONE each") are realEstateImage, a picture of the page shown.
  const COSTS = Object.freeze({
    buildHouse: 1, saveToComputer: 1, saveZip: 5, emailBackup: 1, printPackage: 2, savePdf: 5, saveDxf: 15,
    export3d: 1, printModel: 5, photo3d: 1, realEstatePdf: 5, realEstateImage: 1,
    // EMAIL TO DRAFTER on the 3D bone menu (jb, 7 Dec 2026: "1 bone"),
    // taken once the mail has gone.
    emailDrafter3d: 1,
  });
  const STORAGE_KEY = 'draft-bone-wallet';

  // A stored wallet the code can trust: numbers coerced, a missing or
  // mangled record reseeds, and a lastDripAt in the FUTURE (clock set
  // back, restored VM) clamps to now so it can never freeze the faucet.
  const normalise = (raw, now) => {
    const stored = raw && typeof raw === 'object' ? raw : null;
    const balance = Number(stored?.balance);
    const lastDripAt = Number(stored?.lastDripAt);
    const createdAt = Number(stored?.createdAt);
    if (!stored || !Number.isFinite(balance) || !Number.isFinite(lastDripAt)) {
      return { balance: SEED_BONES, lastDripAt: now, createdAt: now };
    }
    return {
      balance: Math.max(0, Math.floor(balance)),
      lastDripAt: Math.min(lastDripAt, now),
      createdAt: Number.isFinite(createdAt) ? createdAt : now,
    };
  };

  // The hourly drip, pure. AT or above the cap the clock PARKS — elapsed
  // time is discarded (lastDripAt rides now), so a spend from the cap
  // starts a fresh hour toward the next bone and nothing banks above the
  // ceiling. BELOW the cap, whole hours grant and the fraction carries in
  // lastDripAt — no fractional loss, no double grants across reloads.
  const applyDrip = (state, now, cap = capNow()) => {
    let { balance, lastDripAt, createdAt } = state;
    if (lastDripAt > now) lastDripAt = now;
    if (balance >= cap) return { balance, lastDripAt: now, createdAt };
    const whole = Math.floor((now - lastDripAt) / DRIP_MS);
    if (whole <= 0) return { balance, lastDripAt, createdAt };
    const grant = Math.min(whole, cap - balance);
    balance += grant;
    lastDripAt = balance >= cap ? now : lastDripAt + whole * DRIP_MS;
    return { balance, lastDripAt, createdAt };
  };

  const store = state => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch { /* storage unavailable — the wallet lives for the session */ }
  };

  const loadRaw = () => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); }
    catch { return null; }
  };

  // THE ACCOUNT'S TWO POTS NOW: what the server last said, the hours since,
  // less the spends it has not heard about yet. Free first, then paid -- the
  // same order the server takes them in.
  const ofAccount = (mine, now) => {
    const { balance, lastDripAt } = applyDrip({ balance: mine.free, lastDripAt: mine.freeAt, createdAt: 0 }, now, mine.cap);
    let free = balance, paid = mine.paid;
    mine.pending.forEach(({ n }) => {
      const taken = Math.min(free, n);
      free -= taken;
      paid = Math.max(0, paid - (n - taken));
    });
    return { balance: free + paid, free, paid, lastDripAt, createdAt: 0, cap: mine.cap,
      nextDripMs: free >= mine.cap ? null : Math.max(0, lastDripAt + DRIP_MS - now) };
  };

  // The wallet after the drip, persisted when anything changed (a first
  // run seeds and writes). nextDripMs is the wait for the next free bone —
  // null at the cap, where no bone is coming. cap is the ceiling in force
  // (10, or 25 with the code on the NOTES pad).
  const read = (now = Date.now(), cap = capNow()) => {
    if (REPLAY) return { balance: 999, lastDripAt: now, createdAt: now, cap, nextDripMs: null };
    const mine = purse();
    if (mine) return ofAccount(mine, now);
    const raw = loadRaw();
    const before = normalise(raw, now);
    const state = applyDrip(before, now, cap);
    if (!raw || state.balance !== before.balance || state.lastDripAt !== before.lastDripAt) {
      store(state);
    }
    return {
      ...state,
      cap,
      nextDripMs: state.balance >= cap ? null : Math.max(0, state.lastDripAt + DRIP_MS - now),
    };
  };

  // Spend n bones: true and decremented when the wallet covers it, false
  // untouched otherwise — never negative. Storage is re-read here so two
  // open tabs can't both spend the same last bone off a stale copy.
  const spend = (n, now = Date.now(), cap = capNow()) => {
    const count = Number(n);
    if (!Number.isFinite(count) || count <= 0) return false;
    if (REPLAY) return true;
    const mine = purse();
    if (mine) return ofAccount(mine, now).balance >= count && window.DraftAccount.spend(count);
    const state = applyDrip(normalise(loadRaw(), now), now, cap);
    if (state.balance < count) { store(state); return false; }
    store({ ...state, balance: state.balance - count });
    return true;
  };

  // "1 bone" / "3 bones" -- one spelling for every card that names a price.
  const bonesWord = n => `${n} bone${Number(n) === 1 ? '' : 's'}`;

  window.DraftBoneWallet = Object.freeze({
    SEED_BONES,
    DRIP_MS,
    DRIP_CAP,
    BIG_CAP,
    BONES_CODE,
    PROJECTS_CODE,
    CODE_LINES,
    padHas,
    ownerTools,
    cap: capNow,
    COSTS,
    STORAGE_KEY,
    normalise,
    applyDrip,
    read,
    spend,
    bonesWord,
  });
})();
}
