import type { NextConfig } from "next";
const config: NextConfig = {
  // The Dockerfile runs the self-contained server; Vercel builds its own way.
  output: process.env.VERCEL ? undefined : "standalone",
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Loaded from node_modules at run time instead of being bundled.
  serverExternalPackages: ["nodemailer"],
  poweredByHeader: false,
  devIndicators: false,
  outputFileTracingExcludes: {
    "/*": [
      "./.original-copy/**/*",
      "./penumbra-website/**/*",
      "./tests/**/*",
      "./.impeccable/**/*",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};
export default config;
