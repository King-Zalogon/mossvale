import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRateLimiter} from '../lib/mcp/rate-limit.js';

test('the request after the limit is rejected with a Retry-After value', () => {
  let time = 1000;
  const limiter = createRateLimiter({limit: 30, windowMs: 60_000, now: () => time});
  for (let i = 0; i < 30; i += 1) assert.equal(limiter.check('a').allowed, true);
  const blocked = limiter.check('a');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 60);
  assert.equal(limiter.check('b').allowed, true, 'other tokens are unaffected');
});

test('the window resets after it expires', () => {
  let time = 0;
  const limiter = createRateLimiter({limit: 1, windowMs: 1000, now: () => time});
  assert.equal(limiter.check('a').allowed, true);
  assert.equal(limiter.check('a').allowed, false);
  time = 1000;
  assert.equal(limiter.check('a').allowed, true);
});

test('memory stays bounded by maxKeys', () => {
  const limiter = createRateLimiter({limit: 5, maxKeys: 10, now: () => 0});
  for (let i = 0; i < 100; i += 1) limiter.check(`k${i}`);
  assert.ok(limiter.size() <= 10);
});

test('the MCP route limits before calling the database', () => {
  const route = readFileSync(new URL('../app/api/mcp/route.js', import.meta.url), 'utf8');
  assert.ok(route.indexOf('rateLimiter.check(tokenHash)') < route.indexOf('await isAuthorized(supabase'));
  assert.match(route, /errorResponse\(429/);
});
