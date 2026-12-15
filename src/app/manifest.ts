import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION } from "@/src/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MST GRS | ระบบแก้ไขผลการเรียนคงค้างโรงเรียนเมืองสุราษฎร์ธานี",
    short_name: "MST GRS",
    description: SITE_DESCRIPTION,
    lang: "th",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
