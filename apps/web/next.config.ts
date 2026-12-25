import type { NextConfig } from "next";

// Rewrites are resolved during the build and baked into the output, so a Vercel
// build without API_URL would ship a site that sends every API call to localhost.
if (process.env.VERCEL && !process.env.API_URL) {
  throw new Error(
    "API_URL is not set. Add the Railway API address to the Vercel project's environment variables and redeploy.",
  );
}

const apiUrl = process.env.API_URL ?? "http://localhost:3001";

const nextConfig: NextConfig = {
  // The end-to-end run builds into its own folder, so its build, which points
  // at its own API, never replaces the one a developer is running.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  transpilePackages: ["@prudent/ui", "@prudent/api-client"],
  agentRules: false,
  // The default bottom-left badge covers the theme switch at the foot of the sidebar.
  devIndicators: { position: "bottom-right" },
  experimental: {
    agentUpgrade: false,
  },
  // The content security policy needs a nonce per request, so it is set in
  // proxy.ts; these headers are the same for every response.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
        ],
      },
    ];
  },
  // The browser must reach the API on this origin so the session cookie stays
  // first-party. The API's global prefix is also "api", so the path passes through.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
