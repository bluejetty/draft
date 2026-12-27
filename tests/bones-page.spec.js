// HANDING OUT BONES (jb, 18 Dec 2026: "then i can issue myself a bunch of
// bones"): BONES.html, for the owner only, against the REAL Worker code
// (accounts-server.js). Its rules are in proto/accounts-worker-harness.js.
const { test, expect } = require('@playwright/test');
const accountsServer = require('./accounts-server.js');

let at;
test.beforeEach(async ({ context, baseURL }) => { at = await accountsServer(context, baseURL); at.env.ADMIN_EMAIL = 'owner@example.ca'; });
test.afterEach(() => at.close());

async function signIn(page, email) {
  await page.goto('/ACCOUNT.html');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'SEND THE LINK' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-account-view', 'sent');
  await page.goto('about:blank');
  await page.goto(at.link());
  await page.locator('[data-enter]').click();
  await expect(page.locator('body')).toHaveAttribute('data-account-view', 'in');
}
const state = (page, name) => expect(page.locator('body')).toHaveAttribute('data-bones-page', name);
const holds = page => page.locator('[data-holds]');
const history = page => page.locator('[data-history] tbody tr');
const give = async (page, n, why = '') => {
  await page.getByLabel('Bones', { exact: true }).fill(String(n));
  await page.getByLabel(/What for/).fill(why);
  await page.getByRole('button', { name: 'ADD BONES' }).click();
};

test('shut to everyone but the owner', async ({ page }) => {
  await page.goto('/BONES.html');
  await state(page, 'shut');
  await expect(page.locator('[data-why-shut]')).toContainText('Sign in');
  await signIn(page, 'pat@example.ca');
  await expect.poll(() => at.calls.filter(c => c === 'GET /me').length).toBeGreaterThan(0);
  await expect(page.locator('[data-owner]')).toBeHidden();
  await page.goto('/BONES.html');
  await state(page, 'shut');
  await expect(page.locator('[data-why-shut]')).toContainText('only for the owner');
  await expect(page.locator('[data-open]').first()).toBeHidden();
});

test('the owner takes 500, and they are on the drawing page', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await signIn(page, 'owner@example.ca');
  await page.locator('[data-owner]').click();
  await state(page, 'open');
  await page.locator('[data-people] button', { hasText: 'owner@example.ca' }).click();
  await expect(holds(page)).toContainText('10 free and 0 paid');
  await give(page, 500, 'for <b>drafting</b>');
  await expect(page.locator('#said')).toHaveText('Gave 500 bones to owner@example.ca.');
  await expect(holds(page)).toContainText('10 free and 500 paid');
  await expect(history(page).first()).toContainText('Given: for <b>drafting</b>');
  await expect(history(page).first()).toContainText('+500');
  await expect(page.locator('[data-people] tbody tr').first()).toContainText('500');
  await page.goto('/SPECS.html');
  await expect(page.locator('#foot-lane [data-account]')).toHaveText('10 FREE + 500 BONES');
  await page.evaluate(() => window.DraftBoneWallet.spend(15));
  await expect.poll(async () => (await at.DB.prepare('SELECT paid FROM purses').first()).paid).toBe(495);
  await page.goto('/BONES.html');
  await page.getByLabel('Email').fill('owner@example.ca');
  await page.getByRole('button', { name: 'FIND' }).click();
  await expect(history(page), 'one spend is one row').toHaveCount(2);
  await expect(history(page).first()).toContainText('Used in SPECS (10 free, 5 paid)');
  await expect(history(page).first()).toContainText('-15');
  expect(errors).toEqual([]);
});

test('a gift the connection lost, pressed again, is given once', async ({ page, context }) => {
  await signIn(page, 'owner@example.ca');
  await page.goto('/BONES.html');
  await page.locator('[data-people] button').first().click();
  // It gets there; the answer does not come back.
  let lose = true;
  await context.route('**/admin/give', async route => {
    if (!lose) return route.fallback();
    lose = false;
    const req = route.request();
    const { ref, n } = req.postDataJSON();
    await at.DB.prepare('UPDATE purses SET paid = paid + ?, rev = rev + 1').bind(n).run();
    await at.DB.prepare("INSERT INTO ledger (account_id, at, change, pot, why, by_account, ref) VALUES (1, 1, ?, 'paid', '', 1, ?)").bind(n, ref).run();
    return route.abort();
  });
  await give(page, 50);
  await expect(page.locator('#said')).toContainText('could not be reached');
  await page.getByRole('button', { name: 'ADD BONES' }).click();
  await expect(page.locator('#said')).toHaveText(/Gave 50 bones/);
  await expect(holds(page)).toContainText('50 paid');
});

test('an unknown email is said, and SIGN THEM OUT EVERYWHERE signs them out', async ({ page, browser, baseURL }) => {
  await signIn(page, 'owner@example.ca');
  const other = await browser.newContext({ baseURL });
  await at.serve(other);
  const pat = await other.newPage();
  await signIn(pat, 'pat@example.ca');
  await page.goto('/BONES.html');
  await state(page, 'open');
  await page.locator('[data-people] button', { hasText: 'pat@example.ca' }).click();
  await expect(page.locator('[data-name]')).toHaveText('pat@example.ca');
  await page.getByLabel('Email').fill('nobody@example.ca');
  await page.getByRole('button', { name: 'FIND' }).click();
  await expect(page.locator('#said')).toContainText('Nobody has signed in');
  await expect(page.locator('[data-person]').first()).toBeHidden();
  await page.locator('[data-people] button', { hasText: 'pat@example.ca' }).click();
  await expect(page.locator('[data-places]')).toContainText('1 browser');
  await page.locator('[data-out]').click();
  await expect(page.locator('[data-places]')).toContainText('Not signed in');
  expect(await pat.evaluate(() => window.DraftAccount.check())).toEqual({ email: null, unsure: false });
  await state(page, 'open');
  await other.close();
});

test('it fits a phone', async ({ page }) => {
  await signIn(page, 'owner@example.ca');
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/BONES.html');
  await state(page, 'open');
  await page.locator('[data-people] button').first().click();
  await give(page, 5, 'a reason that is quite a long one to fit on a phone');
  await expect(history(page)).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
