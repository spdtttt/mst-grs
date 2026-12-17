import { PrismaClient } from "@/src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// ใช้ client ตัวเดียว: hot reload ตอน dev จะสร้าง client ใหม่ทุกครั้งจน connection เต็ม
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    // pooled (Supavisor transaction mode, port 6543)
    adapter: new PrismaPg({ 
      connectionString: process.env.DATABASE_URL,
      max: 3,
      connectionTimeoutMillis: 5_000,
    }),
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
