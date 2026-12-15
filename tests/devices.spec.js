// Device fit: iPhone Pro Max, iPhone Duo (outer, inner, inner landscape), desktop.
// Guards the UX/spacing pass: iOS input zoom, pre-rendered chrome, the compact
// mini nav, readable measure, and a header that fits short landscape screens.
const { test, expect } = require('@playwright/test');

const MOCK_REPOS = [
  { name: 'project-alpha', description: 'A test project', language: 'TypeScript', html_url: 'https://github.com/test/alpha', fork: false, stargazers_count: 10, forks_count: 2, pushed_at: new Date().toISOString() },
  { name: 'project-beta', description: 'Another project', language: 'Python', html_url: 'https://github.com/test/beta', fork: false, stargazers_count: 3, forks_count: 1, pushed_at: new Date().toISOString() },
  { name: 'project-gamma', description: 'Third project', language: 'JavaScript', html_url: 'https://github.com/test/gamma', fork: false, stargazers_count: 1, forks_count: 0, pushed_at: new Date().toISOString() },
];

test.beforeEach(async ({ page }) => {
  await page.route('**/analytics.manaiakalani.info/**', route => route.abort());
  await page.route('**/api.github.com/users/*/repos*', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_REPOS) })
  );
  await page.route('**/vendor/web-vitals@*/**', route => route.abort());
  await page.addInitScript(() => {
    try { localStorage.removeItem('mnk:gh_repos_cache'); } catch (e) {}
  });
});

test.describe('single screen', () => {
  for (const [path, sel] of [['/thoughts', '#thought-search'], ['/thoughts', '#thoughts-jump-nav'], ['/projects', '.search-input']]) {
    test(`${path} ${sel}: font-size is >=16px so iOS Safari does not zoom on focus`, async ({ page }) => {
      await page.goto(path);
      const size = await page.locator(sel).first().evaluate(el => parseFloat(getComputedStyle(el).fontSize));
      expect(size).toBeGreaterThanOrEqual(16);
    });
  }

  test('chrome is pre-rendered: real h1, nav and footer without JavaScript', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.locator('header h1')).toHaveText('MANAIAKALANI');
    await expect(page.locator('.site-nav a')).toHaveCount(4);
    await expect(page.locator('footer .social-icons a')).toHaveCount(6);
    await expect(page.locator('.theme-toggle svg')).toHaveCount(2);
    await ctx.close();
  });

  test('chrome is not injected twice when JS runs over the pre-rendered markup', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('header h1')).toHaveCount(1);
    await expect(page.locator('.site-nav')).toHaveCount(1);
    await expect(page.locator('#ascii-cube')).toHaveCount(1);
  });

  test('mini nav stays above content in both scroll directions and hides at the top', async ({ page }) => {
    await page.goto('/thoughts');
    const mini = page.locator('.mini-nav');
    await expect(mini).toHaveAttribute('inert', '');
    await expect(mini).not.toHaveClass(/is-shown/);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
    await expect(mini).toHaveClass(/is-shown/);
    await expect.poll(() => mini.evaluate(el => {
      const link = el.querySelector('a');
      const r = link.getBoundingClientRect();
      return Math.abs(el.getBoundingClientRect().top) < 1 &&
        link.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    })).toBe(true);
    await page.evaluate(() => window.scrollBy(0, -2));
    await expect(mini).toHaveClass(/is-shown/);
    await expect(mini).not.toHaveAttribute('inert', '');
    await expect(mini.locator('a[aria-current="page"]')).toHaveAttribute('href', '/thoughts');
    const heights = await mini.locator('a').evaluateAll(els => els.map(a => a.getBoundingClientRect().height));
    for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
    const width = await mini.evaluate(el => el.scrollWidth - el.clientWidth);
    expect(width, 'mini nav fits without horizontal scroll').toBeLessThanOrEqual(1);

    await mini.locator('.mini-nav__top').click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5);
    await expect(mini).not.toHaveClass(/is-shown/);
  });

  test('header gradient pauses once the header scrolls out of view', async ({ page }) => {
    await page.goto('/thoughts');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.locator('#site-header')).toHaveClass(/is-offscreen/);
    const state = await page.locator('#site-header').evaluate(el => getComputedStyle(el).animationPlayState);
    expect(state).toBe('paused');
  });

  test('about copy and thoughts keep a readable line length', async ({ page }) => {
    await page.goto('/');
    const ch = await page.locator('.about-text p').first().evaluate(el => {
      const probe = document.createElement('span');
      probe.textContent = '0';
      el.appendChild(probe);
      const w = probe.getBoundingClientRect().width;
      probe.remove();
      return el.getBoundingClientRect().width / w;
    });
    expect(ch, "about measure (was ~120ch before the 65ch cap)").toBeLessThanOrEqual(70);
    await page.goto('/thoughts');
    const listWidth = await page.locator('.thoughts-list').evaluate(el => el.getBoundingClientRect().width);
    expect(listWidth).toBeLessThanOrEqual(46 * 16 + 1);
  });

  test('featured project cards are h3 under the "Featured Projects" h2', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#featured-projects .project-card h3').first()).toBeVisible();
    await expect(page.locator('#featured-projects .project-card h2')).toHaveCount(0);
  });

  test('handmade-homepages webring is gone everywhere', async ({ page }) => {
    for (const path of ['/', '/now', '/colophon']) {
      await page.goto(path);
      const html = await page.content();
      expect(html).not.toMatch(/cameronsworld|zombo\.com|handmade homepages/i);
    }
  });

  test('footer text links and the fishhook line meet the 44px touch target', async ({ page }) => {
    await page.goto('/');
    const sizes = await page.locator('.footer-links a, .scorpius-trigger').evaluateAll(els =>
      els.map(el => ({ t: el.textContent.trim().slice(0, 20), h: el.getBoundingClientRect().height }))
    );
    expect(sizes.length).toBeGreaterThanOrEqual(7);
    for (const s of sizes) expect(s.h, s.t).toBeGreaterThanOrEqual(44);
  });

  test('footer animation toggle: Cube / Swarm switch, persist, and meet 44px', async ({ page }) => {
    await page.goto('/');
    const sw = page.locator('.viz-switch');
    const wrapper = page.locator('.cube-wrapper');
    await wrapper.scrollIntoViewIfNeeded();
    await expect(wrapper).toHaveAttribute('data-viz', 'cube');
    await expect(sw).toBeVisible();
    await expect(sw.locator('[aria-pressed="true"]')).toHaveText('Cube');
    for (const b of await sw.locator('button').all()) {
      const box = await b.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await sw.getByRole('button', { name: 'Swarm' }).click();
    await expect(sw.locator('[aria-pressed="true"]')).toHaveText('Swarm');
    await expect(page.locator('#ascii-cube')).toHaveCount(1);
    expect(await page.evaluate(() => localStorage.getItem('mnk:footer-viz'))).toBe('swarm');
    await page.reload();
    await wrapper.scrollIntoViewIfNeeded();
    await expect(wrapper).toHaveAttribute('data-viz', 'swarm');
    await expect(page.locator('.viz-switch [aria-pressed="true"]')).toHaveText('Swarm');
  });

  test('footer animation toggle stays hidden without JavaScript', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.locator('.viz-switch')).toBeHidden();
    await ctx.close();
  });

  test('short landscape screens keep the header compact so About starts above the fold', async ({ page }, info) => {
    const vp = page.viewportSize();
    test.skip(!(vp.width > vp.height && vp.height <= 700), 'short landscape only');
    await page.goto('/');
    const h = await page.locator('#site-header').evaluate(el => el.getBoundingClientRect().height);
    expect(h, 'header height').toBeLessThanOrEqual(vp.height * 0.6);
    const about = await page.locator('#about h2').boundingBox();
    expect(about.y).toBeLessThan(vp.height);
  });

  test('header controls clear the wordmark', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.cmdk-launcher')).toBeVisible();
    // Measure the glyphs, not the full-width block: on wide, short screens the
    // corner controls sit beside the wordmark rather than above it.
    const word = await page.locator('header h1').evaluate(el => {
      const r = document.createRange();
      r.selectNodeContents(el);
      const b = r.getBoundingClientRect();
      return { x: b.left, y: b.top, width: b.width, height: b.height };
    });
    for (const sel of ['.theme-toggle', '.geocities-toggle', '.cmdk-launcher']) {
      const b = await page.locator(sel).boundingBox();
      const overlaps = b.x < word.x + word.width - 1 && b.x + b.width > word.x + 1 &&
        b.y < word.y + word.height - 1 && b.y + b.height > word.y + 1;
      expect(overlaps, `${sel} overlaps the wordmark`).toBe(false);
    }
  });
});

test('intro starts in the first screen and primary navigation fits one row', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const rows = await page.locator('.site-nav a').evaluateAll(links =>
    links.map(link => Math.round(link.getBoundingClientRect().top))
  );
  expect(new Set(rows).size).toBe(1);
  const intro = await page.locator('.about-text > p').first().boundingBox();
  expect(intro.y + 24).toBeLessThan(page.viewportSize().height);

  // Rotate the Pro Max and Duo cover while the page is open.
  const { width, height } = page.viewportSize();
  if (width === 440 || width === 466) {
    await page.setViewportSize({ width: height, height: width });
    const rotated = await page.locator('.about-text > p').first().boundingBox();
    expect(rotated.y + 24).toBeLessThan(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(height);
  }
});

test('search fits a shortened viewport and can be dismissed by touch', async ({ page }) => {
  await page.goto('/');
  const launcher = page.locator('.cmdk-launcher');
  await launcher.click();
  const menu = page.locator('#cmdk-dialog');
  await expect(menu).toBeVisible();
  await page.setViewportSize({ width: page.viewportSize().width, height: 360 });
  await expect.poll(() => menu.evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(360);
  expect(await menu.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  const close = menu.getByRole('button', { name: 'Close search' });
  // Measure the layout box independently of the dialog entrance transform.
  expect(await close.evaluate(el => Math.min(el.offsetWidth, el.offsetHeight))).toBeGreaterThanOrEqual(44);
  await close.click();
  await expect(menu).not.toBeVisible();
  await expect(launcher).toHaveAttribute('aria-expanded', 'false');
});

test('Uses ships every list icon in the HTML', async ({ request }) => {
  const html = await (await request.get('/uses')).text();
  const icons = html.match(/<span class="uses-icon"[^>]*>/g);
  expect(icons.length).toBeGreaterThan(0);
  expect(html.match(/<span class="uses-icon"[^>]*><svg\b/g)).toHaveLength(icons.length);
});

test('tagline completes and stays visible after a return visit', async ({ page }) => {
  await page.goto('/');
  const line = 'Turning problems into solutions, framing memories, and dad 24/7.';
  await expect(page.locator('#typing-effect')).toHaveText(line, { timeout: 4500 });
  await page.locator('.site-nav a[href="/uses"]').click();
  await expect(page.locator('.uses-icon svg').first()).toBeVisible();
  await page.locator('.cmdk-launcher').click();
  await expect(page.locator('#cmdk-dialog')).toBeVisible();
  await page.goto('/');
  await expect(page.locator('.typing-live')).toHaveCount(0);
  await expect(page.locator('#typing-effect')).toHaveText(line);
});

test('Now uses an h2 for the current project', async ({ page }) => {
  await page.goto('/now');
  await expect(page.locator('.building-card h2')).toBeVisible();
});

test('static cube remains visible if WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (name, ...args) {
      return name.includes('webgl') ? null : original.call(this, name, ...args);
    };
  });
  await page.goto('/uses');
  const wrapper = page.locator('.cube-wrapper');
  const attempted = page.waitForRequest('**/vendor/three@*/build/three.module.min.js');
  await wrapper.scrollIntoViewIfNeeded();
  await attempted;
  await expect(wrapper).toHaveCSS('background-image', /cube-poster/);
  await expect(page.locator('.viz-switch')).toBeHidden();
});

test('stalled sources time out and retry restores projects', async ({ page }, info) => {
  test.skip(!['desktop', 'iphone-duo-outer'].includes(info.project.name), 'check one desktop and phone');
  let release;
  const stalled = new Promise(resolve => { release = resolve; });
  const hold = async route => { await stalled; await route.abort().catch(() => {}); };
  await page.route('**/api/repos', hold);
  await page.route('**/api.github.com/**', hold);
  try {
    await page.goto('/projects');
    const retry = page.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeVisible({ timeout: 7500 });
    await expect(page.locator('#all-projects')).toHaveAttribute('aria-busy', 'false');
    await page.route('**/api/repos', route => route.fulfill({ json: { repos: MOCK_REPOS } }));
    await retry.click();
    await expect(page.locator('#all-projects .project-card')).toHaveCount(MOCK_REPOS.length);
  } finally {
    release();
  }
});

test.describe('delayed GeoCities download', () => {
  // A service worker can bypass page.route and finish before the second tap.
  test.use({ serviceWorkers: 'block' });

  test('a second tap cancels a pending GeoCities switch and a later tap works', async ({ page }) => {
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route('**/geocities.js?v=*', async route => { await held; await route.continue(); });
    await page.goto('/');
    const toggle = page.locator('.geocities-toggle');
    try {
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-busy', 'true');
      await toggle.click();
    } finally {
      release();
    }
    await page.waitForFunction(() => typeof window.applyGeoCities === 'function');
    await expect(page.locator('.gc-construction-banner')).toHaveCount(0);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(page.locator('.gc-construction-banner')).toHaveCount(1);
  });
});
