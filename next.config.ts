import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const config: NextConfig = {
  serverExternalPackages: ["firebase-admin", "nodemailer", "country-state-city"],
  images: { formats: ["image/avif", "image/webp"] },
  // Customer accounts were retired: old links land somewhere useful instead of a 404.
  async redirects() {
    return [
      { source: "/portal", destination: "/track", permanent: false },
      { source: "/portal/:path*", destination: "/track", permanent: false },
      { source: "/register", destination: "/quote", permanent: false },
      { source: "/verify-email", destination: "/login", permanent: false },
    ];
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};
export default config;
