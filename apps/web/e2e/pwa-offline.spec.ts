import { test, expect } from '@playwright/test';

test('the web app manifest can be installed', async ({ request }) => {
  const manifest = await (await request.get('/site.webmanifest')).json();
  expect(manifest).toMatchObject({ short_name: 'ETA', display: 'standalone' });
  expect(manifest.icons.length).toBeGreaterThan(0);
  const purposes = manifest.icons.map((icon: { purpose: string }) => icon.purpose);
  expect(purposes).toEqual(expect.arrayContaining(['any', 'maskable']));
});

test('the service worker shows the offline page and stores no API answers', async ({ page, context }) => {
  // Any plain file of the site: in development the pages themselves remove the service worker
  await page.goto('/robots.txt');
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    }
    await fetch('/api/v1/courses').catch(() => undefined);
  });
  const stored = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) urls.push(...(await (await caches.open(name)).keys()).map((item) => item.url));
    return urls;
  });
  expect(stored.some((url) => url.endsWith('/offline'))).toBe(true);
  expect(stored.filter((url) => url.includes('/api/'))).toEqual([]);

  await context.setOffline(true);
  await page.goto('/courses');
  await expect(page.getByText('You are offline').first()).toBeVisible();
  await context.setOffline(false);
});
