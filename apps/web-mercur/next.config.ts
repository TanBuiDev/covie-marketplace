import type { NextConfig } from 'next';

const COVIE_API_INTERNAL = process.env.COVIE_API_INTERNAL_URL || 'http://127.0.0.1:8081';

const nextConfig: NextConfig = {
  ...(process.env.COVIE_STANDALONE === 'true' ? {
    output: "standalone" as const,
    outputFileTracingRoot: process.cwd(),
    turbopack: { root: process.cwd() },
  } : {}),
  trailingSlash: false,
  reactStrictMode: true,
  experimental: {
    authInterrupts: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: 'http', hostname: 'localhost' },
      { protocol: 'http', hostname: '127.0.0.1' },
      { protocol: 'https', hostname: '**' },
    ],
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${COVIE_API_INTERNAL}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
