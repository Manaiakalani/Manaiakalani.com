const { test, expect } = require('@playwright/test');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

test('cached navigation beats a stalled server and refreshes in the background', async ({ page }) => {
  const worker = fs.readFileSync(path.join(__dirname, '..', 'sw.js'));
  let slow = false;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    if (req.url === '/sw.js') {
      res.setHeader('Content-Type', 'application/javascript');
      return res.end(worker);
    }
    res.setHeader('Content-Type', 'text/html');
    if (slow && req.url === '/uses') {
      await gate;
      return res.end('refreshed');
    }
    res.end('original');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  try {
    await page.goto(origin);
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    slow = true;
    await page.goto(origin + '/uses', { timeout: 3000 });
    await expect(page.locator('body')).toHaveText('original');
    const latency = await page.evaluate(() => performance.getEntriesByType('navigation')[0].responseStart);
    expect(latency).toBeLessThan(1000);
    release();
    await expect.poll(() => page.evaluate(async () => (await caches.match('/uses')).text())).toBe('refreshed');
    slow = false;
    await page.reload();
    await expect(page.locator('body')).toHaveText('original');
  } finally {
    release();
    server.close();
    server.closeAllConnections();
  }
});

test('prepared GeoCities mode responds within 250 ms', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.loadGeoCitiesAssets('high'));
  const elapsed = await page.evaluate(async () => {
    const toggle = document.querySelector('.geocities-toggle');
    const start = performance.now();
    toggle.click();
    await new Promise(resolve => requestAnimationFrame(resolve));
    return performance.now() - start;
  });
  await expect(page.locator('.gc-construction-banner')).toBeVisible();
  expect(elapsed).toBeLessThan(250);
});
