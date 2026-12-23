import type { NextConfig } from 'next';

const isProduction = process.env.NODE_ENV === 'production';
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '';

// A live site that calls localhost looks fine but cannot load or save anything,
// so stop the deployment instead of publishing it.
if (process.env.VERCEL_ENV === 'production') {
  const missing = [
    'NEXT_PUBLIC_API_URL',
    'NEXT_PUBLIC_APP_URL',
    'NEXT_PUBLIC_FIREBASE_API_KEY',
    'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
  ].filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Set these variables in Vercel before deploying: ${missing.join(', ')}`);
  }
  if (!apiUrl.startsWith('https://')) {
    throw new Error('NEXT_PUBLIC_API_URL must be the public https:// address of the API');
  }
}

function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js injects inline bootstrap scripts; the dev server also needs eval
  `script-src 'self' 'unsafe-inline' https://apis.google.com${isProduction ? '' : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  [
    "connect-src 'self'",
    originOf(apiUrl) || 'http://localhost:5000',
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://www.googleapis.com',
    isProduction ? '' : 'ws: http://localhost:* http://127.0.0.1:*',
  ].join(' '),
  [
    "frame-src 'self' https://accounts.google.com",
    'https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com',
    authDomain ? `https://${authDomain}` : '',
  ].join(' '),
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ['@eta/types', '@eta/config', '@eta/utils', '@eta/validation'],
  // The e2e sign-in bypass must never be compiled into a production build
  env: isProduction ? { NEXT_PUBLIC_ENABLE_E2E_AUTH: 'false' } : {},
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // Google sign-in opens a popup that must be able to report back
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
        ],
      },
      {
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      },
    ];
  },
};

export default nextConfig;
