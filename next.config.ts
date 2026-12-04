import type { NextConfig } from "next";
import { ROLE_HOME, ROLE_LANDING, type Role } from "./src/lib/domain";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // หน้าแรกของแต่ละ role (ROLE_HOME): redirect ใน page.tsx ทำให้ partialPrefetching ตรวจ instant ไม่ผ่าน
  async redirects() {
    return (Object.keys(ROLE_HOME) as Role[]).map((role) => ({
      source: ROLE_HOME[role],
      destination: ROLE_LANDING[role],
      permanent: false,
    }));
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "scontent.fbkk22-2.fna.fbcdn.net" },
      { protocol: "https", hostname: "scontent.fbkk22-7.fna.fbcdn.net" }
    ]
  }
};

export default nextConfig;
