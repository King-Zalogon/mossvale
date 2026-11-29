import test from 'node:test';
import assert from 'node:assert/strict';
import {createGateTicket, verifyGateTicket} from '../lib/gate-ticket.js';

const secret = 'x'.repeat(40);
const userA = '11111111-1111-4111-8111-111111111111';
const userB = '22222222-2222-4222-8222-222222222222';

test('a ticket verifies for the user it was issued to', async () => {
  assert.equal(await verifyGateTicket(secret, await createGateTicket(secret, userA), userA), true);
});

test('a ticket issued for user A is rejected for user B', async () => {
  assert.equal(await verifyGateTicket(secret, await createGateTicket(secret, userA), userB), false);
});

test('expired and tampered tickets are rejected', async () => {
  const issued = Date.now() - 11 * 60 * 1000;
  assert.equal(await verifyGateTicket(secret, await createGateTicket(secret, userA, issued), userA), false);
  const ticket = await createGateTicket(secret, userA);
  const [body, signature] = ticket.split('.');
  assert.equal(await verifyGateTicket(secret, `${body}.${signature.slice(0, -2)}AA`, userA), false);
  assert.equal(await verifyGateTicket('y'.repeat(40), ticket, userA), false);
});

test('tickets without a subject, or a missing user, are rejected', async () => {
  const now = Date.now();
  const payload = Buffer.from(JSON.stringify({app: 'mossvale', iat: now, exp: now + 60_000})).toString('base64url');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const sig = Buffer.from(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))).toString('base64url');
  assert.equal(await verifyGateTicket(secret, `${payload}.${sig}`, userA), false);
  assert.equal(await verifyGateTicket(secret, await createGateTicket(secret, userA), null), false);
  await assert.rejects(createGateTicket(secret, undefined));
});

test('the ticket does not contain the raw user id', async () => {
  const ticket = await createGateTicket(secret, userA);
  assert.ok(!Buffer.from(ticket.split('.')[0], 'base64url').toString().includes(userA));
});
