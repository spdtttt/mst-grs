import type { MetadataRoute } from "next";
import { SITE_URL } from "@/src/lib/site";

// robots.txt: ให้เก็บเฉพาะหน้าสาธารณะ หน้าของแต่ละ role ต้อง login (bot เปิดก็ได้แค่ redirect ไป /login) และ API ไม่ต้องเก็บ
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/std/", "/teacher/", "/acdm/", "/admin/", "/manager/", "/api/", "/notifications"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
