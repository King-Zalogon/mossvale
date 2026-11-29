import {NextResponse} from 'next/server.js';
import {apiFailure, requireSameOrigin} from '../../../lib/account/http.js';

export async function POST(request) {
  try {
    // Rejects cross-site logout requests. Note: requireSameOrigin trusts x-forwarded-host/proto,
    // which is safe on Vercel because the platform overwrites them; do not expose this app behind a proxy that forwards client-supplied values.
    requireSameOrigin(request);
  } catch (error) {
    return apiFailure(error);
  }
  const response = NextResponse.json({ok: true});
  response.cookies.set('mossvale_gate', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/game',
    maxAge: 0,
  });
  return response;
}
