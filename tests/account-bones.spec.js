// THE BONES FOLLOW THE EMAIL (jb, 18 and 26 Dec 2026): signed in, the wallet
// is the account's -- 10 free that refill, and paid ones that do not -- on
// every computer; not signed in, everything is as it was. Against the REAL
// Worker code (accounts-server.js); its own rules are in
// proto/accounts-worker-harness.js.
const { test, expect } = require('@playwright/test');
const accountsServer = require('./accounts-server.js');

const EMAIL = 'kris@example.ca';
let at;
test.afterEach(() => at.close());

const lane = page => page.locator('#foot-lane [data-account]');
const bones = page => page.evaluate(() => { const w = window.DraftBoneWallet.read(); return [w.balance, w.free, w.paid]; });
const spend = (page, n) => page.evaluate(count => window.DraftBoneWallet.spend(count), n);
const onServer = async () => { const p = await at.DB.prepare('SELECT free, paid FROM purses').first(); return [p.free, p.paid]; };
const give = paid => at.DB.prepare('UPDATE purses SET paid = ?, rev = rev + 1').bind(paid).run();
async function signIn(page) {
  await page.goto('/ACCOUNT.html');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByRole('button', { name: 'SEND THE LINK' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-account-view', 'sent');
  await page.goto('about:blank');
  await page.goto(at.link());
  await page.locator('[data-enter]').click();
  await expect(page.locator('body')).toHaveAttribute('data-account-view', 'in');
}

test('nobody signed in: SIGN IN in the foot lane, the browser\'s own 3 bones, and no calls', async ({ page, context, baseURL }) => {
  at = await accountsServer(context, baseURL);
  for (const file of ['MODEL', 'PROJECT', 'LAYOUT', 'BONEYARD', 'SPECS', 'REALESTATEPLAN']) {
    await page.goto(`/${file}.html`);
    await expect(lane(page), file).toHaveText('SIGN IN');
  }
  await expect(lane(page)).toHaveAttribute('target', '_blank');
  expect(await page.evaluate(() => window.DraftBoneWallet.read().balance)).toBe(3);
  expect(await spend(page, 1)).toBe(true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('draft-bone-wallet')).balance)).toBe(2);
  expect(at.calls).toEqual([]);
});

test('signed in: 10 free, spent free first and then paid, on the page and on the server', async ({ page, context, baseURL }) => {
  at = await accountsServer(context, baseURL);
  await page.goto('/SPECS.html');
  await spend(page, 1);
  await signIn(page);
  await page.goto('/BONEYARD.html');
  await expect(lane(page)).toHaveText('10 FREE BONES');
  await expect(lane(page)).toHaveAttribute('title', new RegExp(EMAIL));
  await expect(page.locator('#bone-balance')).toHaveText('10');
  expect(await spend(page, 3)).toBe(true);
  await give(150);
  await page.reload();
  await expect(lane(page)).toHaveText('7 FREE + 150 BONES');
  await expect(page.locator('#bone-balance'), 'the bone shows them together').toHaveText('157');
  await page.goto('/PROJECT.html');
  await expect(page.locator('#bone-balance'), 'on PROJECT too').toHaveText('157');
  await page.goto('/BONEYARD.html');

  expect(await spend(page, 15), 'a DXF').toBe(true);
  expect(await bones(page), 'off the count at once').toEqual([142, 0, 142]);
  await expect(lane(page)).toHaveText('0 FREE + 142 BONES');
  await expect.poll(onServer).toEqual([0, 142]);
  expect(await spend(page, 143), 'more than there are').toBe(false);
  expect(await bones(page)).toEqual([142, 0, 142]);
  expect((await at.DB.prepare("SELECT why FROM ledger WHERE pot = 'paid'").first()).why).toBe('BONEYARD');

  // SIGN OUT: this browser's own wallet is where it was left.
  await page.goto('/ACCOUNT.html');
  await page.locator('[data-out]').click();
  await expect(page.locator('body')).toHaveAttribute('data-account-view', 'ask');
  await page.goto('/SPECS.html');
  await expect(lane(page)).toHaveText('SIGN IN');
  expect(await page.evaluate(() => window.DraftBoneWallet.read().balance)).toBe(2);
  expect(await page.evaluate(() => localStorage.getItem(window.DraftAccount.BONES_KEY)), 'nothing of the account left behind').toBeNull();
});

test('another computer: the same email, the same bones', async ({ page, context, browser, baseURL }) => {
  at = await accountsServer(context, baseURL);
  await signIn(page);
  await page.goto('/SPECS.html');
  await spend(page, 4);
  await expect.poll(onServer).toEqual([6, 0]);
  const other = await browser.newContext({ baseURL });
  await at.serve(other);
  const laptop = await other.newPage();
  await signIn(laptop);
  await laptop.goto('/SPECS.html');
  await expect(lane(laptop)).toHaveText('6 FREE BONES');
  await other.close();
});

test('no internet: a spend still works, and is counted once it is back', async ({ page, context, baseURL }) => {
  at = await accountsServer(context, baseURL);
  await signIn(page);
  await page.goto('/SPECS.html');
  await expect(lane(page)).toHaveText('10 FREE BONES');
  at.up = false;
  expect(await spend(page, 2)).toBe(true);
  await page.evaluate(() => window.DraftAccount.sync());
  expect(await bones(page)).toEqual([8, 8, 0]);
  await page.reload();
  await expect(lane(page), 'remembered over a reload').toHaveText('8 FREE BONES');
  expect(await onServer(), 'not heard of yet').toEqual([10, 0]);
  at.up = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(onServer).toEqual([8, 0]);
  await expect.poll(() => page.evaluate(() => window.DraftAccount.purse().pending.length)).toBe(0);
  expect(await bones(page), 'and not taken twice').toEqual([8, 8, 0]);
});

test('a server from before the bones: signed in, and this browser\'s own carry on', async ({ page, context, baseURL }) => {
  at = await accountsServer(context, baseURL);
  // Before signing in, so no answer with bones in it can land after they are cleared.
  await context.route('**/me', route => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' },
    contentType: 'application/json', body: JSON.stringify({ email: EMAIL }) }));
  await signIn(page);
  await page.evaluate(() => localStorage.removeItem(window.DraftAccount.BONES_KEY));
  await page.goto('/SPECS.html');
  await expect(lane(page)).toHaveText('SIGNED IN');
  expect(await page.evaluate(() => window.DraftBoneWallet.read().balance)).toBe(3);
  expect(await spend(page, 1)).toBe(true);
  expect(await page.evaluate(() => window.DraftBoneWallet.read().balance)).toBe(2);
});
