// SIGN IN BY EMAILED LINK (jb, 18 Dec 2026, and 26 Dec: "yes email linked (no
// password)"). ACCOUNT.html and account.js against the REAL Worker code
// (workers/accounts/worker.mjs) over a real SQLite; only the mail is a
// stand-in. The Worker's own rules are in proto/accounts-worker-harness.js.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');
const standInD1 = require('./d1-stand-in.js');

const API = 'https://roughdrafter-accounts.bluejetty.workers.dev';
let worker, DB, realFetch;
test.beforeAll(async () => {
  worker = (await import(pathToFileURL(path.join(__dirname, '..', 'workers', 'accounts', 'worker.mjs')).href)).default;
});
test.beforeEach(() => { DB = standInD1(); realFetch = global.fetch; });
test.afterEach(() => { DB.close(); global.fetch = realFetch; });

async function server(context, baseURL) {
  const at = { mails: [], calls: [], up: true, clock: Date.now() };
  global.fetch = async (url, opts) => { at.mails.push(JSON.parse(opts.body)); return new Response('{}'); };
  const env = { DB, RESEND_KEY: 'k', ALLOWED_ORIGINS: new URL(baseURL).origin, NOW: () => at.clock };
  await context.route(`${API}/**`, async route => {
    const req = route.request();
    if (!at.up) return route.abort();
    at.calls.push(`${req.method()} ${new URL(req.url()).pathname}`);
    const res = await worker.fetch(new Request(req.url(), { method: req.method(), headers: await req.allHeaders(),
      body: req.method() === 'POST' ? req.postData() || '' : undefined }), env);
    return route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  at.link = () => /http\S+#link=[0-9a-f]{64}/.exec(at.mails.at(-1).text)[0];
  return at;
}
const view = (page, name) => expect(page.locator('body')).toHaveAttribute('data-account-view', name);
const askFor = async (page, email) => {
  await page.goto('/ACCOUNT.html');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'SEND THE LINK' }).click();
  await view(page, 'sent');
};
const signIn = async (page, at, email) => {
  await askFor(page, email);
  await page.goto('about:blank');
  await page.goto(at.link());
  await page.locator('[data-enter]').click();
  await view(page, 'in');
};

test('type an email, press the link, signed in; still in after a reload', async ({ page, context, baseURL }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const at = await server(context, baseURL);
  await askFor(page, 'kris@example.ca');
  await expect(page.locator('[data-view="sent"]')).toContainText('kris@example.ca');
  expect(await page.evaluate(() => window.DraftAccount.email()), 'asking is not signing in').toBeNull();

  // Pressed in the mail, which opens a tab of its own.
  const tab = await context.newPage();
  await tab.goto(at.link());
  await view(tab, 'link');
  expect(tab.url(), 'the token is off the address bar').not.toContain('link=');
  expect(at.calls, 'and opening the page did not use it').not.toContain('POST /enter');
  await tab.locator('[data-enter]').click();
  await view(tab, 'in');
  await expect(tab.locator('[data-view="in"]')).toContainText('kris@example.ca');
  await tab.reload();
  await view(tab, 'in');
  expect(await tab.evaluate(() => window.DraftAccount.check())).toEqual({ email: 'kris@example.ca', unsure: false });
  expect(errors).toEqual([]);
});

test('a link used once is dead, and the page offers a new one', async ({ page, context, baseURL }) => {
  const at = await server(context, baseURL);
  await signIn(page, at, 'kris@example.ca');
  await page.locator('[data-out]').click();
  await view(page, 'ask');
  await page.goto(at.link());
  await view(page, 'link');
  await page.locator('[data-enter]').click();
  await view(page, 'ask');
  await expect(page.locator('#said')).toContainText('has been used');
});

test('the server unreachable: said, the link kept, and nobody signed out by it', async ({ page, context, baseURL }) => {
  const at = await server(context, baseURL);
  await askFor(page, 'kris@example.ca');
  await page.goto('about:blank');
  await page.goto(at.link());
  at.up = false;
  await page.locator('[data-enter]').click();
  await expect(page.locator('#said')).toContainText('could not be reached');
  await view(page, 'link');
  at.up = true;
  await page.locator('[data-enter]').click();
  await view(page, 'in');
  at.up = false;
  await page.reload();
  await view(page, 'in');
  expect(await page.evaluate(() => window.DraftAccount.check())).toEqual({ email: 'kris@example.ca', unsure: true });
});

test('SIGN OUT EVERYWHERE signs the other computer out', async ({ page, context, browser, baseURL }) => {
  const at = await server(context, baseURL);
  await signIn(page, at, 'kris@example.ca');
  const other = await browser.newContext({ baseURL });
  // The same accounts, from another browser.
  const there = await server(other, baseURL);
  const laptop = await other.newPage();
  await signIn(laptop, there, 'kris@example.ca');
  await laptop.locator('[data-everywhere]').click();
  await view(laptop, 'ask');
  await page.reload();
  await view(page, 'ask');
  expect(await page.evaluate(() => localStorage.getItem(window.DraftAccount.KEY))).toBeNull();
  await other.close();
});

test('it fits a phone, on every skin', async ({ page, context, baseURL }) => {
  await server(context, baseURL);
  await page.setViewportSize({ width: 360, height: 640 });
  for (const mode of ['day', 'night']) {
    await page.goto(`/ACCOUNT.html?mode=${mode}`);
    await view(page, 'ask');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole('button', { name: 'SEND THE LINK' })).toBeInViewport();
  }
});
