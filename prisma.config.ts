import "dotenv/config";
import { defineConfig } from "prisma/config";

// CLI (migrate, studio) ต่อตรง port 5432: migration รันผ่าน pooler แบบ transaction ไม่ได้
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: process.env.DIRECT_URL,
  },
});
