# BOARD — sign in by email, and bones that belong to the account

**jb, 18 Dec 2026**, after asking how to get his 25 bones without waiting a
day for the drip:

> *"in the future we will need to add 'user signin' to the program so their
> bones can stay linked to the email they sign in with, maybe we should go
> ahead and start working on that and then i can issue myself a bunch of
> bones"*

Status: **STEPS 1 AND 2 BUILT (26 Dec 2026).** Step 1 is set up in Cloudflare
and jb has signed in; step 2 needs the newer code pasted in (`Putting in newer
code` in `workers/accounts/README.md`), and until it is, a signed-in browser
carries on with its own bones. **Step 3 BUILT (26 Dec 2026)**: `BONES.html`,
for the address in the worker's `ADMIN_EMAIL` setting. **Step 4
BUILT (26 Dec 2026)**: `PRIVACY.html`, and DELETE on the owner's page. With it,
jb's welcome gift: 25 bones to the first 20 people who sign up, and a message
that pops up with any bones he gives. Three things changed
in the building:

- **A press does not wait for the server.** The page keeps its own copy of the
  count, takes the bones off it at once, and sends the spend after, again and
  again until the server has it (`account.js`). A slow or missing connection
  never holds up a SAVE. The server's count is the real one.
- **SIGN IN and "7 FREE + 150 BONES" stand in the foot lane**, beside REPORT A
  PROBLEM; the number on the bone is the two together.

- **No cookie.** A cookie from the worker's address is a third-party cookie to
  our sites, and Brave (jb's browser) and Safari drop those. The page keeps
  the session and sends it as a header instead.
- **The mail comes from `sign-in@bluejetty.ca` to start**, the domain the
  BACKUP FILE mail already uses. `sign-in@roughdrafter.com` is one setting
  (`MAIL_FROM`) once that domain is in Resend.

And one rule added: **the link opens a page with a SIGN IN button.** Mail
scanners open every link in a message, and would use it up first.

The rest as agreed 18 Dec. This is the server-side ledger `bone-wallet.js`
has been pointing at since board #261 ("Real enforcement arrives with the
server-side ledger (#52)"), so this is board #52's first concrete shape.

---

## What jb agreed

**Sign in with an emailed link, no password.**

> *"good point about storing people passwords that could go bad if emails
> are leaked not as bad, kindof bad but not as bad"*

- The person types their email and presses SIGN IN. The page says *"Check
  your email — we sent you a sign-in link."* **They are not in yet.**
- The email's SIGN IN button is what lets them in, and is the proof they own
  that address — every time, not just the first. The first sign-in creates
  the account, so every account on file has a proven email from day one.
- A link works **once**, lasts **15 minutes**, and only a few go to any one
  address an hour (no flooding someone's inbox). Typing someone else's email
  gets them an email they ignore; it gets the typer nothing.
- No passwords are stored, so a leak can never hand out the keys to anyone's
  other accounts. Kept per person: the email, the bone balance and the bone
  history. Nothing else.
- The weak spot is the same as every "forgot password": whoever controls the
  inbox can sign in. A second step (a code by text) can come later if ever
  needed. A "Sign in with Google" button or an optional password can also be
  added later if customers ask; not in the first build.

**Staying signed in** — until the first of:

1. **60 days without a visit** (rolling: every visit restarts the clock, so
   anyone using it monthly stays signed in);
2. SIGN OUT pressed;
3. the browser's cookies / site data cleared, or a private window closed;
4. **SIGN OUT EVERYWHERE**, from their account or from jb's admin page (a
   lost laptop: the bones are the account's, so nothing is lost).

Each computer and browser signs in on its own.

**Two pots of bones** (jb: *"can we mark those 'free bones' seperate from the
'paid bones' somehow"*):

- **Free** — refills on its own, up to 10 (the drip that exists today).
- **Paid** — what jb issues or, later, a customer buys. **Never refills.**
- **A spend takes free bones first**, paid only once the free pot is empty.
  150 paid and 6 used a day: the 150 are never touched. A 25-bone day: 10
  free and 15 paid, and tomorrow the free pot refills as usual.
- The foot shows both: **7 free + 150**.

**Signing in is a bonus, never a gate** (jb: *"people will be able to still
use the program without signing on right, they just get the PAID bones when
they sign on right and may a few extra perks that we can determine later"*).
Not signed in, everything works as today: the free bones drip in that
browser's wallet, honour system and all. Signing in adds bones that follow
the person between computers, bones jb issues (or, later,
that they buy), and perks to be decided later.

---

## How it would be built

Same pattern as the projects worker: a small Cloudflare Worker jb pastes in,
kept in the repo so it is never lost.

- **`workers/accounts/worker.mjs`** — sign-in links, sessions, the ledger.
- **Cloudflare D1** (Cloudflare's small SQL database, free tier) holds three
  tables:

  ```
  accounts   id, email, free, freeAt, paid, createdAt, admin
  sessions   tokenHash, accountId, lastSeen, createdAt      -- 60-day rolling
  ledger     accountId, at, change, pot, why, by            -- every + and -
  ```

  Sign-in link tokens are kept only as hashes, and expire in 15 minutes.
- **Email** through **Resend**, the service already behind `bluejetty-mail`
  (the BACKUP FILE emails). The accounts worker gets the same key as a secret
  of its own; the key never touches the site.
- **The session** is an HttpOnly cookie on the worker's address, so page
  scripts can never read it.
- **Spending moves to the server when signed in.** A page asks the worker to
  spend before it does the thing (SAVE AS, PRINT PACKAGE...), and the worker
  takes free first, then paid, and writes the ledger line. Prices stay the
  ones in `bone-wallet.js` COSTS, read by the worker from one shared list.
- **jb's admin page** (`admin/`, his account flagged admin): find an account
  by email, **ADD BONES** (paid pot, with a reason that goes in the ledger),
  see its history, SIGN OUT EVERYWHERE. This is where jb issues himself a
  bunch of bones.

**Privacy.** Storing customers' emails needs a short privacy note on the site:
what is kept (email, bones, history), why, and how to have an account deleted
(jb deletes it from the admin page).

### Build order

1. **Accounts worker + D1 + sign-in** — the SIGN IN box, the email, the
   cookie, SIGN OUT / SIGN OUT EVERYWHERE. Tested in a harness the way the
   projects worker is (an in-memory D1 stand-in), and end to end against the
   real worker code in Playwright.
2. **The two pots and the ledger**, the foot showing *free + paid*, spending
   through the worker when signed in.
3. **The admin page** — ADD BONES, history, sign everyone out.
4. **The privacy note.**

**jb's part, once, in Cloudflare:** create the D1 database, create the
accounts worker and paste its code, bind the database, add the Resend key
and his own email as the first admin. About 15 minutes, with step-by-step
notes in `workers/accounts/README.md` when it is written.

---

## jb's answers (18 Dec 2026)

1. **The free drip stays one an hour, up to 10** (*"one an hour"*). Asked
   whether to change it: not yet. The thing to watch is the day bones are
   **sold** -- one an hour lets a heavy user collect up to 24 free in a day,
   which undercuts a paid pot. **When buying bones arrives, switch the free
   pot to "refills to 10 once a day, at midnight".**
2. **First sign-in starts fresh**, the browser wallet left behind: the new
   account gets its 10 free bones and **no welcome bonus** -- *"the 10 free
   bones is good we won't give any bonus bones"*; *"don't want to give too
   many away, they probably won't sign in until they want PAID bones"*.
3. **Online saving for clients: probably, later** (*"probabl should hey but
   if everybody saves online that will be alot of files and take up alot of
   space"*). The space is cheap -- a .draft is 50 KB to 1 MB, R2 is free to
   10 GB and about 2 cents a GB-month after (1,000 clients x 20 versions x
   1 MB = 20 GB, about 30 cents a month). Kept tidy from the start by:
   - a **limit per account** (say 50 MB, or the last 20 versions of each file);
   - **an online save costs a bone**, which also gives the paid pot a use;
   - **accounts idle a year** are emailed a warning, then their files removed.

   A phase after sign-in and the two pots work, not in the first build.
4. **From `sign-in@roughdrafter.com`** -- *"that sounds good to me"*. The
   domain needs adding in Resend (DNS records on roughdrafter.com), part of
   jb's one-time setup.

## Buying bones (a later phase)

jb: *"i will set up the bone prices so if they buy larger quanities they will
get extras"*. Bundles, the bigger the more extra -- the shape only, jb sets
the sizes and prices (e.g. 50; 100 + 10 extra; 250 + 40 extra). A bundle's
bones, extras included, all go into the **paid** pot, one ledger line each
(`bought`, `extra`). Payment through Stripe Checkout, so card numbers never
touch the site. This is also the day the free drip moves to 10 a day (answer
1 above).

## Sign-in replaces the notepad codes (jb, 18 Dec 2026)

> *"i guess only me for now so 3DBONES - but once we get the signin system we
> can use that and i can allow my email (or other emails if i want to allow it
> for other emails later"* -- *"once i get the sigin working we probably wont
> need the secret notepad codes anymore we can just link any extra bonus stuff
> to an email"*

- **Perks belong to an account**, switched on per email on jb's admin page:
  the binder (ROUGH-BINDER, SAVE TO BINDER), ONLINE saving, the viewer's
  PROJECTS, and anything later. Today each hangs on a code on the NOTES pad
  (3DBONES, 25BONES and the lock code); once sign-in works the codes go, and nobody
  can find a perk by reading the page source.
- The worker checks the account (its session), not just a shared password,
  for the binder and online saves -- jb's upload password can then retire too.

## Still open

Nothing, for the first build.
