import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // deploy.sh builds into a separate folder and swaps it in, so the live site never serves a half-built folder
  distDir: process.env.NEXT_DIST_DIR || ".next",
  async redirects() {
    // One canonical host for Google: www.calscanai.app -> calscanai.app
    return [{ source: "/:path*", has: [{ type: "host", value: "www.calscanai.app" }], destination: "https://calscanai.app/:path*", permanent: true }];
  },
  async rewrites() {
    // In production Apache/nginx sends /api/* straight to the API; this rewrite is a safety net.
    const api = process.env.INTERNAL_API ?? "http://127.0.0.1:8788";
    return [
      { source: "/api/:path*", destination: `${api}/:path*` },
      // Product and recipe photos are served from our own domain (the API downloads and resizes them once)
      { source: "/img/:file", destination: `${api}/v1/img/:file` },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
    ] }];
  },
};
export default config;
