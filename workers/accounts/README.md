# ROUGH DRAFTER ACCOUNTS: Cloudflare setup

This folder holds the code for the small Cloudflare program ("Worker") behind
**SIGN IN**. A person types their email, gets a link, presses it, and is in. No
passwords are kept anywhere.

You set this up once, by hand. About 15 minutes. Until you do, nothing on the
site changes, and nothing links to the sign-in page yet.

## 1. Make the database

1. Log in at <https://dash.cloudflare.com>.
2. In the left menu open **Storage & Databases** → **D1 SQL Database**.
3. Press **Create Database**. Name it `roughdrafter-accounts`, leave the rest,
   press **Create**. That's all: the Worker makes its own tables.

## 2. Make the Worker

1. Left menu: **Workers & Pages** → **Create** → **Create Worker**
   (pick "Start with Hello World").
2. Name it `roughdrafter-accounts` and press **Deploy**.
3. Press **Edit code**. Delete everything in the editor, paste in the whole of
   [`worker.mjs`](worker.mjs) from this folder, and press **Deploy**.

## 3. Connect the database

On the Worker's page: **Bindings** → **Add** → **D1 database**.
Variable name: `DB` (capitals, exactly). Database: `roughdrafter-accounts`. Save.

## 4. Let it send mail

1. Log in at <https://resend.com> (the service that already sends the BACKUP
   FILE emails). Open **API Keys** → **Create API Key**. Name it `sign-in`,
   permission **Sending access**, and copy the key. It is shown only once.
2. Back on the Worker: **Settings** → **Variables and Secrets** → **Add**.
   Type: **Secret**. Name: `RESEND_KEY`. Value: the key. Save / Deploy.

Never paste that key into a chat, an email or the repo.

## 5. Say who the owner is

On the Worker: **Settings** → **Variables and secrets** → **Add variable**.
Key: `ADMIN_EMAIL`. Value: the email you sign in with. Press **Add variable
and deploy**. That email, and no other, can open `BONES.html` to hand out
bones. (More than one: put commas between.)

## 6. Try it

1. Open `https://roughdrafter-accounts.bluejetty.workers.dev/me`. It should say
   `{"error":"This page cannot sign in here."}`. That means it is running.
2. Open `https://draft.bluejetty.ca/ACCOUNT.html`, type your email, press
   **SEND THE LINK**, and press the link in the email. Signed in as the owner,
   the page has a **HAND OUT BONES** button.

If the page says the email could not be sent, look at the Worker's **Logs**:
the line starting "Resend said" gives the reason.

## Putting in newer code

When this file's code changes, only the code needs doing again. The database,
the key and everyone's bones stay as they are.

1. Open [`worker.mjs`](worker.mjs) on GitHub and press the copy button at the
   top right of the code.
2. In Cloudflare: **Compute** → **Workers & Pages** → `roughdrafter-accounts`
   → **Edit code**.
3. Click in the code, **Ctrl+A**, **Delete**, **Ctrl+V**, then **Deploy**.

## Later, if you want

- **Mail from roughdrafter.com.** It comes from `sign-in@bluejetty.ca` because
  that domain is already set up in Resend. To change it, add roughdrafter.com
  under **Domains** in Resend (check first whether your plan allows a second
  one), then add a variable to the Worker: type **Text**, name `MAIL_FROM`,
  value `RoughDrafter <sign-in@roughdrafter.com>`.
- **More or fewer welcome gifts.** The first 20 people to sign up get 25 bones.
  To change the 20, add a **Text** variable `WELCOME_FIRST`, for example `50`.
  `0` stops them. You get an email for each one, and those stop when the gifts
  do.
- **Another site address.** Add a **Text** variable `ALLOWED_ORIGINS`, for
  example `https://something.example`. Commas between more than one.

## What it keeps

The email address, when the account was made, when each browser last visited,
the bones, and a line for each time some were spent (how many, when, and from
which page), and the message that went with a gift. `PRIVACY.html` tells
people this, so change it there too if it changes. **DELETE** on `BONES.html`
removes all of it for one person. Links and sessions are kept only as scrambled fingerprints, so a copy
of the database could not sign anyone in. Used links are cleared after a day
and sessions after 60 days without a visit.

## The key for customer copies

The first time the owner signs in, the Worker makes one random key and keeps it
in the `locks` table. Customer copies (SAVE .DRAFT on the 3D page) are sealed
with it, and only the owner's own sign-in is ever given it. **Never delete that
table**: a copy sealed with a lost key cannot be opened again as a drawing. The
3D view in it still can.
