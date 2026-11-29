import test from 'node:test';
import assert from 'node:assert/strict';
import nextConfig from '../next.config.mjs';
import {POST} from '../app/api/logout/route.js';

const rules = await nextConfig.headers();
const global = Object.fromEntries(rules.find(rule => rule.source === '/:path*').headers.map(({key, value}) => [key, value]));

test('every route receives the baseline security headers', () => {
  assert.equal(global['X-Frame-Options'], 'DENY');
  assert.equal(global['Content-Security-Policy'], "frame-ancestors 'none'");
  assert.equal(global['Strict-Transport-Security'], 'max-age=63072000; includeSubDomains');
  assert.match(global['Permissions-Policy'], /camera=\(\)/);
  assert.match(global['Permissions-Policy'], /microphone=\(\)/);
  assert.match(global['Permissions-Policy'], /geolocation=\(\)/);
  assert.equal(global['X-Content-Type-Options'], 'nosniff');
  assert.ok(global['Referrer-Policy']);
});

test('the private game block is kept', () => {
  const game = rules.find(rule => rule.source === '/game/:path*');
  assert.ok(game.headers.some(h => h.key === 'Cache-Control' && h.value.includes('no-store')));
});

const logout = headers => POST(new Request('https://mossvale.example/api/logout', {method: 'POST', headers}));

test('logout rejects cross-origin and origin-less POSTs', async () => {
  assert.equal((await logout({origin: 'https://evil.example'})).status, 403);
  assert.equal((await logout({})).status, 403);
});

test('logout accepts same-origin POSTs and clears the gate cookie', async () => {
  const response = await logout({origin: 'https://mossvale.example', host: 'mossvale.example'});
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie'), /mossvale_gate=;/);
});
