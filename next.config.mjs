/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {key: 'X-Frame-Options', value: 'DENY'},
          // Only frame-ancestors for now; a full script/style CSP is not enforced here.
          {key: 'Content-Security-Policy', value: "frame-ancestors 'none'"},
          {key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains'},
          {key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()'},
          {key: 'X-Content-Type-Options', value: 'nosniff'},
          {key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin'},
        ],
      },
      {
        source: '/game/:path*',
        headers: [
          {key: 'Cache-Control', value: 'private, no-store, max-age=0'},
          {key: 'X-Content-Type-Options', value: 'nosniff'},
          {key: 'Referrer-Policy', value: 'no-referrer'},
        ],
      },
    ];
  },
};

export default nextConfig;
