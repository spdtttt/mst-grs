import type { NextConfig } from "next";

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
    return [
      { source: "/teacher", destination: "/teacher/dashboard", permanent: false },
      { source: "/std", destination: "/std/dashboard", permanent: false },
      { source: "/admin", destination: "/admin/students", permanent: false },
      { source: "/acdm", destination: "/acdm/dashboard", permanent: false },
      { source: "/manager", destination: "/manager/overview", permanent: false },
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
