import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // hide the idle dev badge (it overlapped the page corners); errors still show during development
  devIndicators: false,
  // Embedded Postgres (local fallback when DATABASE_URL is not set) and the PDF reader ship WASM/worker
  // files, so they are loaded from node_modules at runtime instead of being bundled.
  serverExternalPackages: ["@electric-sql/pglite", "unpdf", "mammoth"],
  experimental: {
    // CV uploads go through a Server Action; the default limit is 1 MB.
    serverActions: { bodySizeLimit: "4.5mb" }, // Vercel functions accept up to 4.5 MB
  },
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
