# Vercel deployment policy

Mossvale production deploys from the `main` branch. Changes are accumulated through pull requests into `integration`; after several are ready, one pull request from `integration` to `main` releases them together and conserves Vercel's daily deployment quota. Pull requests and other branches are for development. Do not promote a preview or deploy production as part of ordinary issue work.

## Project setting

In the Vercel project dashboard, open **Settings → Environments → Production** and set **Production Branch** to `main`. This is a project-level setting and cannot be enforced by a repository file. The project owner confirmed that the displayed Production Branch is `main` on 2026-10-06.

For the `mossvale` project in the `King-Zalogon` team, **Preview Deployments** is disabled at the project level. Pull requests and other non-production branches therefore do not create preview deployments. Keep this separate from the Production Branch setting: confirm that Production Branch remains `main` so pushes to `main` continue through the existing production build.

## Repository guard

`vercel.json` defines an Ignored Build Step: commits whose `VERCEL_GIT_COMMIT_REF` is not `main` exit with code `0` (skip the build/deployment); `main` exits with code `1` (continue the existing Vercel build). Keep the existing framework and build settings unchanged when editing this guard.

The guard is defense in depth for branch/PR builds. It does not replace setting the Vercel Production Branch to `main`, and it does not itself publish or promote a deployment.

The game keeps the signed entry gate at its existing ten-minute lifetime. On boot, and once more if required art fails, the game renews that ticket through the authenticated `/api/launch` route before retrying resources. This preserves the private asset boundary while preventing a long-lived tab from misreporting portal redirects as missing artwork.

## Security headers

`next.config.mjs` sends these headers on every route (`/:path*`): `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'` (only that directive; no script/style CSP is enforced), `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`. `/game/*` keeps its additional private `Cache-Control` and `Referrer-Policy: no-referrer`. `POST /api/logout` requires a same-origin `Origin` header. `tests/security-headers.test.mjs` covers both.
