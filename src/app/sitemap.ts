import type { MetadataRoute } from "next";
import { SITE_URL } from "@/src/lib/site";

// sitemap.xml: หน้าสาธารณะที่อยากให้ค้นเจอ (ส่งใน Google Search Console > Sitemaps)
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/login`, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE_URL}/register`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
