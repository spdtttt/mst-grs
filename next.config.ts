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
  // service worker ของ push: ห้าม cache (แก้ sw.js แล้วเครื่องผู้ใช้ต้องได้ตัวใหม่) และรันได้แค่สคริปต์จากเว็บเราเอง
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  // หน้าแรกของแต่ละ role (ROLE_HOME): redirect ใน page.tsx ทำให้ partialPrefetching ตรวจ instant ไม่ผ่าน
  async redirects() {
    return (Object.keys(ROLE_HOME) as Role[]).map((role) => ({
      source: ROLE_HOME[role],
      destination: ROLE_LANDING[role],
      permanent: false,
    }));
  },
};

export default nextConfig;
