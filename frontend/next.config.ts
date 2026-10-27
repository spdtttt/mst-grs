import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "scontent.fbkk22-2.fna.fbcdn.net" },
      { protocol: "https", hostname: "scontent.fbkk22-7.fna.fbcdn.net" }
    ]
  }
};

export default nextConfig;
