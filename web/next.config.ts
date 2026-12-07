import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Embedded Postgres (local fallback when DATABASE_URL is not set) and the PDF reader ship WASM/worker
  // files, so they are loaded from node_modules at runtime instead of being bundled.
  serverExternalPackages: ["@electric-sql/pglite", "unpdf", "mammoth"],
  experimental: {
    // CV uploads go through a Server Action; the default limit is 1 MB.
    serverActions: { bodySizeLimit: "6mb" },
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
