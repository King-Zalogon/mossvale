# 443 API hardening

Issue: #443
Branch: claude/443-api-hardening
Status: claimed
PR: none yet
Owner lane: portal / API

## Scope

- Rate limit `POST /api/mcp` per token hash (`lib/mcp/rate-limit.js`, 30 requests per 60 s, in memory per serverless instance; a shared limit would need a Supabase counter RPC and is not built).
- Bind the `/game` gate ticket to the signed-in user: the ticket carries `sub`, an HMAC of the user id, and `proxy.js` compares it with the verified `getClaims()` subject. Tickets without `sub` are rejected (10 minute TTL).
- Dynamic HTML audit recorded in `docs/UI.md`.

Does not touch `next.config.mjs` (PR #451).

## Hotspot files touched

none

## Limitations and next steps

Audit result: no sink needed a fix (see `docs/UI.md`). Remaining of #443: enforced CSP for `/game`, dev pages out of production (see #448). `getClaims()` verifies locally only with asymmetric Supabase signing keys; otherwise it makes one Auth call per `/game` request.
