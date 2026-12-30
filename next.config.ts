import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";
import type { NextConfig } from "next";
import { r2PublicHostname } from "./src/infrastructure/storage/r2-config";

// Windows often has a stale machine-level DATABASE_URL that overrides `.env`.
// Never override explicit isolated test DB environment configuration.
if (process.env.SENIORS_ISOLATED_TEST_DB !== "1") {
  loadEnv({ path: resolve(__dirname, ".env"), override: true });
}

const r2Host = r2PublicHostname();

const browserCsp = (secureMessaging = false) =>
  "default-src 'self'; script-src 'self' 'unsafe-inline'" +
  (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "") +
  (secureMessaging ? " 'wasm-unsafe-eval'" : "") +
  "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data: https:; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com; connect-src 'self' https:; media-src 'self' https: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";

const nextConfig: NextConfig = {
  // Firebase phone auth needs http://127.0.0.1 (not localhost). Without this, dev HMR
  // websocket is blocked and the page can lose client-side interactivity.
  allowedDevOrigins: ["127.0.0.1"],
  serverExternalPackages: ["firebase-admin"],
  poweredByHeader: false,
  compress: true,
  webpack(config, { dev }) {
    if (dev) {
      // Avoid PackFileCacheStrategy ArrayBuffer OOM on Windows/OneDrive
      config.cache = { type: "memory" };
    }
    return config;
  },
  experimental: {
    /** Keep admin page data when switching sidebar tabs (no manual client cache). */
    staleTimes: {
      dynamic: 60,
      static: 300,
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "cdn.pixabay.com",
        pathname: "/**",
      },
      ...(r2Host
        ? [
            {
              protocol: "https" as const,
              hostname: r2Host,
              pathname: "/**",
            },
          ]
        : []),
    ],
  },
  async headers() {
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
      {
        source: "/(.*)\\.(ico|png|jpg|jpeg|gif|webp|avif|svg|woff|woff2)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/logo.png",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/api/tenants/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-store, max-age=0",
          },
        ],
      },
      {
        source: "/api/seniors/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-store, max-age=0",
          },
        ],
      },
      {
        source: "/api/auth/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-store, max-age=0",
          },
        ],
      },
      // App installation metadata must refresh rather than pinning stale icons.
      ...["/manifest.webmanifest", "/pwa-icon-192.png", "/icon.png", "/apple-icon.png"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "no-cache, max-age=0, must-revalidate" }],
      })),
      // M-7: Global security headers + CSP for all routes
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            value:
              browserCsp(),
          },
        ],
      },
      // The encrypted message client needs Rust WebAssembly only. Do not enable
      // general JS eval or change any other CSP directive. The portal opens this
      // page as a fresh document so it receives the narrower route policy.
      {
        source: "/:tenant/:role(student|teacher|parent)/messages",
        headers: [{ key: "Content-Security-Policy", value: browserCsp(true) }],
      },
    ];
  },
};

export default nextConfig;
