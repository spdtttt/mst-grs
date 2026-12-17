import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import { PrismaClient } from "@/src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// ใช้ client ตัวเดียว: hot reload ตอน dev จะสร้าง client ใหม่ทุกครั้งจน connection เต็ม
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrisma(): PrismaClient {
  const pool = new Pool({
    // pooled (Supavisor transaction mode, port 6543)
    connectionString: process.env.DATABASE_URL,
    // ต่อ 1 instance: จำนวน instance x max ต้องไม่เกิน 200 (client สูงสุดของ Supavisor)
    max: 3,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 5_000,
  });
  // Vercel พัก function แล้วตัวจับเวลา idle หยุดเดิน connection จึงค้างจนเต็ม: ให้รอปิดตัวที่ว่างก่อนค่อยพัก (นอก Vercel ไม่ทำอะไร)
  attachDatabasePool(pool);
  return new PrismaClient({ adapter: new PrismaPg(pool) });
}

export const prisma = globalForPrisma.prisma ?? createPrisma();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
