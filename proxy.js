import {NextResponse} from 'next/server';
import {createServerClient} from '@supabase/ssr';
import {verifyGateTicket} from './lib/gate-ticket.js';

async function refreshSupabaseSession(request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next({request});

  let response = NextResponse.next({request});
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const {name, value} of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({request});
        for (const {name, value, options} of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

// Verified subject of the current Supabase session, or null. getClaims checks the
// JWT signature (local with asymmetric signing keys, one Auth call otherwise), so
// a forged cookie cannot claim another user's id. Refreshed cookies are copied to
// `response` so token rotation is not lost on /game requests.
async function readSessionUserId(request, applyCookies) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll: applyCookies,
    },
  });
  try {
    const {data, error} = await supabase.auth.getClaims();
    const sub = data?.claims?.sub;
    return !error && typeof sub === 'string' ? sub : null;
  } catch {
    return null;
  }
}

export async function proxy(request) {
  if (request.nextUrl.pathname === '/game' || request.nextUrl.pathname.startsWith('/game/')) {
    const secret = process.env.MOSSVALE_GATE_SECRET;
    const ticket = request.cookies.get('mossvale_gate')?.value;
    const refreshed = [];
    const userId = secret && ticket ? await readSessionUserId(request, cookies => refreshed.push(...cookies)) : null;
    if (!secret || !userId || !(await verifyGateTicket(secret, ticket, userId))) {
      return NextResponse.redirect(new URL('/?reason=access', request.url));
    }

    const response = NextResponse.next();
    for (const {name, value, options} of refreshed) response.cookies.set(name, value, options);
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    return response;
  }

  return refreshSupabaseSession(request);
}

export const config = {
  matcher: ['/', '/api/launch', '/api/feedback', '/api/feedback-review', '/api/account-save', '/api/mcp-tokens', '/mcp-access', '/game', '/game/:path*'],
};
