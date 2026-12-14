// Verify the custom domain after Azure reports success. Check the public
// URLs (including version queries) so stale edge responses are visible.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const origin = 'https://manaiakalani.com';
const digest = body => createHash('sha256').update(body).digest('hex');
async function get(origin, path) {
  const res = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw Object.assign(new Error(origin + path + ' returned ' + res.status), { status: res.status });
  return res;
}

async function verify(origin) {
  const assets = new Set(['/sw.js']);
  for (const route of ['/', '/uses']) {
    const local = readFileSync(route === '/' ? 'index.html' : 'uses.html', 'utf8');
    const live = await (await get(origin, route)).text();
    for (const [, asset] of local.matchAll(/(?:href|src)="([^"]+\.(?:css|js)\?v=[a-f0-9]+)"/g)) {
      if (!live.includes(asset)) throw new Error(route + ' missing ' + asset);
      assets.add(new URL(asset, origin).pathname + new URL(asset, origin).search);
    }
  }
  await Promise.all([...assets].map(async path => {
    const actual = Buffer.from(await (await get(origin, path)).arrayBuffer());
    const expected = readFileSync('.' + path.split('?')[0]);
    if (digest(actual) !== digest(expected)) throw new Error('Production hash mismatch for ' + path);
  }));
  console.log(origin + ' HTML references and ' + assets.size + ' files verified.');
}

try {
  await verify(origin);
} catch (err) {
  // A hosted runner can be denied by the public edge. Keep content mismatches
  // fatal and explicitly report when only the production origin was verified.
  if (err.status !== 403 || process.env.GITHUB_ACTIONS !== 'true') throw err;
  console.warn('::warning::Public site returned 403 to this runner. Checking Azure production directly. Verify the public domain separately.');
  await verify('https://gray-smoke-07ceed71e.4.azurestaticapps.net');
}
