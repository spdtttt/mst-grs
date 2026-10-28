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
  // ส่ง /api/* ต่อให้ backend: browser เห็นเป็นโดเมนเดียวกัน cookie session จึงเป็น first-party
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.API_URL ?? "http://localhost:4000"}/api/:path*`,
      },
    ];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "scontent.fbkk22-2.fna.fbcdn.net" },
      { protocol: "https", hostname: "scontent.fbkk22-7.fna.fbcdn.net" }
    ]
  }
};

export default nextConfig;
