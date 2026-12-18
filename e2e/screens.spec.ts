import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'docs/shots';

async function signIn(page: Page, email: 'admin@demo' | 'staff@demo') {
  await page.goto('./');
  await page.getByRole('button', { name: new RegExp(email) }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.locator('.kpi-value').first()).not.toBeEmpty();
}

async function uploadSample(page: Page, title: string) {
  const row = page.locator('.sample-list li', { hasText: title });
  await row.getByRole('button', { name: 'Upload' }).click();
}

test.use({ viewport: { width: 1600, height: 1200 } });

// Modals fade in from opacity 0; capture the settled frame.
test.beforeEach(({ page }) => {
  const shot = page.screenshot.bind(page);
  page.screenshot = (o) => shot({ animations: 'disabled', ...o });
});

test('desktop screenshots', async ({ page }) => {
  await signIn(page, 'admin@demo');
  await expect(page.getByRole('status').filter({ hasText: 'Video Ads has no data for Dec 16, 2026' })).toBeVisible();
  // Presets end on the as-of date. Stretch the range to Dec 16 to show the incomplete day.
  await page.locator('.drp-main').click();
  await page.getByRole('radio', { name: 'Last 30 days' }).click();
  await page.getByRole('textbox', { name: 'End' }).fill('2026-12-16');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.locator('.chart .line.partial').first()).toBeAttached();
  const plot = (await page.locator('.chart svg rect').last().boundingBox())!;
  await page.mouse.move(plot.x + plot.width - 10, plot.y + 80);
  await expect(page.locator('.chart-tip')).toContainText('Missing Video Ads');
  await page.screenshot({ path: `${SHOTS}/dashboard.png` });

  await page.goto('./#/upload');
  await uploadSample(page, 'Video Ads, Dec 15 to 17');
  await expect(page.getByText('Preview · not applied')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/upload-preview.png` });
  await page.getByRole('button', { name: /Apply 15 rows/ }).click();
  await expect(page.getByText('Applied Campaign report (15).csv')).toBeVisible();
  await expect(page.locator('.stat-accent .stat-value')).toHaveText('1');
  await expect(page.locator('.stat-danger .stat-value')).toHaveText('1');
  await page.locator('.upload-main').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/upload-result.png` });

  await page.goto('./#/changes');
  await expect(page.getByText('Row replaced').first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/change-log.png` });

  // A reload resets the in-memory workspace and the range picker to their defaults.
  await page.goto('./#/campaigns');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Campaigns' })).toBeVisible();
  await expect(page.locator('.total-row')).toBeVisible();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${SHOTS}/campaigns.png` });
});

test('staff cannot open admin pages', async ({ page }) => {
  await signIn(page, 'staff@demo');
  await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0);
  await page.goto('./#/users');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page).toHaveURL(/#\/dashboard$/);
});

test('a rejected file shows the reason', async ({ page }) => {
  await signIn(page, 'admin@demo');
  await page.goto('./#/upload');
  await uploadSample(page, 'Social Ads, EUR account');
  await expect(page.getByRole('alert')).toContainText('Spend is reported in EUR');
});

test.describe('tablet', () => {
  test.use({ viewport: { width: 820, height: 1180 } });
  test('dashboard and upload at tablet width', async ({ page }) => {
    await signIn(page, 'admin@demo');
    await page.screenshot({ path: `${SHOTS}/tablet-dashboard.png`, fullPage: true });
    await page.goto('./#/upload');
    await uploadSample(page, 'Search Ads, Dec 16 to 17');
    await expect(page.getByText('Preview · not applied')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/tablet-upload.png`, fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBe(0);
  });
});

test('other states: login, loading, empty search, export, users', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/extra-login.png` });

  await page.getByRole('button', { name: /admin@demo/ }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByLabel('Loading workspace')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/extra-loading.png` });

  await page.goto('./#/campaigns');
  await page.getByRole('searchbox', { name: 'Search campaigns' }).fill('snowboard');
  await expect(page.getByText('No campaigns match')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/extra-empty-search.png` });
  await page.getByRole('button', { name: 'Clear search and filters' }).click();

  await page.getByRole('button', { name: 'Export' }).click();
  await expect(page.getByRole('dialog', { name: 'Export campaigns' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/extra-export.png` });
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^northpine_campaigns_\d{8}-\d{8}\.xlsx$/);
  const head = await new Promise<Buffer>((resolve, reject) =>
    file.createReadStream().then((s) => {
      const chunks: Buffer[] = [];
      s.on('data', (c: Buffer) => chunks.push(c));
      s.on('end', () => resolve(Buffer.concat(chunks)));
      s.on('error', reject);
    }),
  );
  expect(head.subarray(0, 2).toString()).toBe('PK');

  await page.goto('./#/users');
  await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  await expect(page.locator('.toast')).toBeHidden({ timeout: 10_000 });
  await page.screenshot({ path: `${SHOTS}/extra-users.png` });
});
