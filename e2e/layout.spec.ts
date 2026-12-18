import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test('campaigns table fits a 1440px laptop without horizontal scroll', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /admin@demo/ }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.goto('./#/campaigns');
  await page.locator('.total-row').waitFor();
  const overflow = await page.locator('.campaigns-table').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
