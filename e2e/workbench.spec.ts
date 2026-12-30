import { expect, test } from '@playwright/test';

test.describe('Telluris CLM Workbench E2E & Visual Regression', () => {
  test('1. Boots cleanly with header, pillar navigation, and zero page errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByText('Telluris CLM').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tools', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Export Hub' })).toBeVisible();

    for (const label of [
      'Home',
      'Field & Risk',
      'Subsurface 3D',
      'Compliance & Risk',
      'Spatial & Plume',
      'Engineering & Stewardship',
      'Frontier & Nexus',
    ]) {
      await expect(page.getByRole('button', { name: label }).first()).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test('2. Switches smoothly across lazy-loaded scientific modules', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', { name: 'Compliance & Risk' }).first().click();
    await page.getByRole('button', { name: /Model A · Notice Econometrics/ }).first().click();
    await expect(page.locator('main')).toBeVisible();

    await page.getByRole('button', { name: 'Frontier & Nexus' }).first().click();
    await page.getByRole('button', { name: /Frontier Lab · Conformal/ }).first().click();
    await expect(page.getByRole('button', { name: 'Conformal Cert' })).toBeVisible();

    await page.getByRole('button', { name: 'Frontier & Nexus' }).first().click();
    await page.getByRole('button', { name: /Nexus v2 · Decision Studio/ }).first().click();
    await expect(page.getByText('Live Data & WQP')).toBeVisible();

    await page.getByRole('button', { name: 'Spatial & Plume' }).first().click();
    await page.getByRole('button', { name: /Natural Earth Global Atlas/ }).first().click();
    await expect(page.locator('main svg:visible').first()).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('3. Tools popover, Scenario A/B bar toggle, and Dark/Cream theme switch work', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await expect(page.getByText('Scenario A/B Comparison Bar')).toBeVisible();
    await page.getByText('Scenario A/B Comparison Bar').click();
    await expect(page.getByText('Scenario A/B Diff:')).toBeVisible();

    // Toggle theme
    const html = page.locator('html');
    const wasDark = await html.evaluate((el) => el.classList.contains('dark'));
    await page.locator('header button[title*="Switch to"]').click();
    const isDarkNow = await html.evaluate((el) => el.classList.contains('dark'));
    expect(isDarkNow).not.toBe(wasDark);
  });

  test('4. Visual regression: zero horizontal overflow on desktop/mobile & widget loads', async ({ page }, testInfo) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2
    );
    expect(desktopOverflow).toBe(false);
    await page.screenshot({ path: testInfo.outputPath('desktop-workbench.png'), fullPage: false });

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2
    );
    expect(mobileOverflow).toBe(false);
    await page.screenshot({ path: testInfo.outputPath('mobile-workbench.png'), fullPage: false });

    await page.goto('/embed-bias-audit.html');
    await expect(page.getByText('30-Second ½-LOR Attenuation vs. Split-Conformal Coverage')).toBeVisible();
  });
});
