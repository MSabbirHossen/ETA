import { test, expect, type Page } from '@playwright/test';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const FACEBOOK_ON_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS]';

const banner = (page: Page) => page.getByTestId('install-banner');

/** Blocks Chrome's own install event, so each test decides when one arrives */
async function blockRealEvent(page: Page) {
  await page.addInitScript(() => {
    window.addEventListener(
      'beforeinstallprompt',
      (event) => {
        if (event.isTrusted) event.stopImmediatePropagation();
      },
      true,
    );
  });
}

async function offerInstall(page: Page, outcome: 'accepted' | 'dismissed') {
  await page.evaluate((result) => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(event, {
      prompt: async () => document.documentElement.setAttribute('data-prompted', 'yes'),
      userChoice: Promise.resolve({ outcome: result }),
    });
    window.dispatchEvent(event);
  }, outcome);
}

async function expectBannerAfterOffer(page: Page) {
  // Repeated because the page may not be listening yet
  await expect(async () => {
    await offerInstall(page, 'dismissed');
    await expect(banner(page)).toBeVisible({ timeout: 500 });
  }).toPass();
}

test.describe('with an install event', () => {
  test.beforeEach(async ({ page }) => {
    await blockRealEvent(page);
    await page.goto('/login');
  });

  test('the words match the device', async ({ page, isMobile }) => {
    await expectBannerAfterOffer(page);
    await expect(banner(page)).toContainText(isMobile ? 'home screen' : 'this computer');
  });

  test('closing the banner keeps it away for 30 days', async ({ page }) => {
    await expectBannerAfterOffer(page);
    await banner(page).getByRole('button', { name: 'Not now' }).click();
    await expect(banner(page)).toHaveCount(0);

    await page.reload({ waitUntil: 'networkidle' });
    await offerInstall(page, 'dismissed');
    await page.waitForTimeout(500);
    await expect(banner(page)).toHaveCount(0);

    await page.evaluate(() =>
      localStorage.setItem('eta_install_dismissed_at', String(Date.now() - 31 * 24 * 60 * 60 * 1000)),
    );
    await page.reload();
    await expectBannerAfterOffer(page);
  });

  test('refusing the browser prompt also counts as closing', async ({ page }) => {
    await expectBannerAfterOffer(page);
    await banner(page).getByRole('button', { name: /^(Add|Install)$/ }).click();
    await expect(page.locator('html')).toHaveAttribute('data-prompted', 'yes');
    await expect(banner(page)).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('eta_install_dismissed_at')))
      .not.toBeNull();
  });
});

test.describe('on an iPhone', () => {
  test.use({ userAgent: IPHONE, viewport: { width: 320, height: 640 } });

  for (const [locale, words] of [
    ['en', 'Add to Home Screen'],
    ['bn', 'Add to Home Screen'],
    ['ar', 'إضافة إلى الشاشة الرئيسية'],
  ]) {
    test(`the banner explains the steps and fits the screen (${locale})`, async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: 'eta_locale', value: locale, url: baseURL! }]);
      await blockRealEvent(page);
      await page.goto('/login');
      await expect(banner(page)).toContainText(words);
      await expect(banner(page).getByRole('button')).toHaveCount(1);
      const box = (await banner(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);

      await banner(page).getByRole('button').click();
      await page.reload({ waitUntil: 'networkidle' });
      await expect(banner(page)).toHaveCount(0);
    });
  }
});

test.describe('inside another app on an iPhone', () => {
  test.use({ userAgent: FACEBOOK_ON_IPHONE });

  test('no steps are shown, because they would not work', async ({ page }) => {
    await blockRealEvent(page);
    await page.goto('/login', { waitUntil: 'networkidle' });
    await expect(banner(page)).toHaveCount(0);
  });
});
