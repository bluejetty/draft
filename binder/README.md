# ROUGH-BINDER

A job's `.draft` files kept online, every version of each, with a backup to
this computer whenever it is wanted. Built after jb saved a full plan over
PHASE1 by accident (18 Dec 2026):

> "maybe we could create a completely seperate program that could keep a
> large set of files like this organized and protected" -- "online probably
> best ... but we should allow the user to save a backup on their comupter
> whenever they want too" -- "when i'm finished the project i can delete the
> online one and keep the backup files, and the backups will still open
> normally right? or i could also reupload the 'backup' online right?"

A separate program, like `suites/` and `viewer/`: nothing else on the site
loads `binder/`, so deleting the folder leaves every other page working.
MODEL's left rail has a PROGRAMS tab with a link to it.

## Where the files are

In the projects worker's bucket (`workers/projects/worker.mjs`), inside the
house's own folder, beside its drawing and customer files:

```
projects/NAME/binder/FILE/v000001    each saved version, never replaced
projects/NAME/binder/FILE/v000002
projects/NAME/binder/FILE/locked     there while the file is locked
```

`FILE` is the file's name made safe (`PHASE1.draft` -> `phase1`). The name as
typed, when it was saved, from where, a note and the files it holds as
holograms ride on each version's metadata, so the bucket's own listing *is*
the binder's index -- there is no second list to fall out of step.

Every binder route needs the upload password (the same one MODEL, ROUGH3D and
the SUITE PLANNER remember). A binder is private; a client sees nothing in it.

## The rules (the worker keeps them, not the page)

- **A save never overwrites.** It is the next version.
- **The same file again is no new version** (jb: "i have been oversaving
  stuff way too much"). The worker compares a SHA-256 of the bytes.
- **A save that says which version it started from** (`X-Based-On`) is told
  when a newer one was saved since, instead of quietly burying it.
- **A locked file** takes no new version and cannot be deleted.
- **A backup put back** keeps each version's own number and date, and never
  lands on a version already there -- putting the same backup back twice
  changes nothing.

## The page

- Password, then a binder by job name (letters, digits, dashes).
- Drop `.draft` files (or PICK FILES) to save them in as new versions.
- Each file: newest version, when, from where, size; the files it holds as
  holograms, with any not in the binder marked; DOWNLOAD; VERSIONS (each
  downloadable -- an older one is named `PHASE1 v3.draft` so it can never be
  mistaken for the newest); LOCK / UNLOCK.
- **BACKUP TO COMPUTER**: one zip, newest versions or every version. Read back
  and checked before it is given out. Laid out to be useful unzipped:

  ```
  PHASE1.draft                                     newest of each file
  versions/PHASE1/v000003 2026-12-18 0837.draft    (every-version backup)
  binder.json                                      what is in it
  ```

  Every file in it opens in Rough Drafter as an ordinary `.draft`, binder or
  no binder -- and each drawing still carries its holograms' files inside it.
- **RESTORE FROM BACKUP**: drop a backup zip (or pick one) and the binder is
  rebuilt -- what it already has is left alone.
- **DELETE BINDER**: only after a full (every-version) backup made there and
  then, checked, and the binder's name typed. Removes the binder only; the
  house's drawing and customer files stay.
- A reminder under the heading when the binder has never been backed up to
  this computer, has newer saves than the last backup, or a week has passed.

## Next steps (agreed with jb, not built yet)

1. **SAVE TO BINDER from MODEL and the SUITE PLANNER.** Not a jump to this
   page -- the drafter stays in the drawing (jb: "good idea leave MODEL
   open"). When a drawing came from a binder, or holds holograms (jb: "or
   even if it just has one or two holograms"), SAVE AS and SAVE SHELF offer
   *SAVE TO BINDER -- new version* as the lit choice, with *save to this
   computer* beside it. The strip then says "PHASE1 saved as v8 in
   NORTH-POINT's binder" with an OPEN BINDER link (a new tab). OPEN FROM
   BINDER beside OPEN.
2. **A hologram remembers its binder file and version**, so its card can say
   "there is a newer 2BD than this one" and UPDATE picks the right file.
3. **PUBLISH**: SAVE stays the drafter's; PUBLISH says which version the
   client's link (ROUGH3D, ROUGH-SUITE) shows, with "publish every save" as a
   per-project switch and one-press back to the version before.
