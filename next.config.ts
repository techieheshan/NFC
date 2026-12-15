import type { NextConfig } from "next";

// Basic browser-side protections on every response. Deliberately small:
//  - SAMEORIGIN, not DENY: the Daily Summary PDF is drawn from a same-site copy of
//    the page inside an iframe (html2canvas), and DENY would break it.
//  - No Content-Security-Policy: it needs a careful pass (inline scripts, fonts,
//    photos) and can silently break screens, so it is its own job.
export const securityHeaders = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
