import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { prisma } from "@/src/lib/prisma";
import type { Role } from "@/src/lib/domain";

// studentCode: มีเฉพาะนักเรียน (null สำหรับ role อื่น)
export type User = { id: string; role: Role; fullName: string; studentCode: string | null };

const SESSION_COOKIE = "session";
const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // วินาที

// token สุ่ม 32 bytes เดาไม่ได้อยู่แล้ว SHA-256 เปล่าพอ (ต่างจากเลขบัตรที่มีแค่ ~10^12 แบบ)
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// cache: Nav, Top และ page เรียกซ้ำใน request เดียวกัน ให้ query DB ครั้งเดียว
// โหลด session + account จาก DB ทุก request: ลบบัญชี ถอด role หรือแก้ข้อมูลบัญชี (revokeSessions) แล้วหลุดทันที
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      role: true,
      expiresAt: true,
      account: {
        select: { id: true, role: true, fullName: true, studentCode: true, extraRoles: { select: { role: true } } },
      },
    },
  });
  // role ใน session ต้องเป็น role หลักหรือ role เสริมของบัญชีนี้ (ผู้ใช้หลาย role เลือกได้ทีละ role)
  // เช็คหมดอายุหลัง query DB: partialPrefetching ห้ามอ่าน Date.now() ก่อนข้อมูลที่ไม่ได้ cache
  if (!session || session.expiresAt.getTime() < Date.now()) return null;
  const { account } = session;
  if (account.role !== session.role && !account.extraRoles.some((r) => r.role === session.role)) return null;
  return { id: account.id, role: session.role, fullName: account.fullName, studentCode: account.studentCode };
});

// เรียกได้เฉพาะใน Server Function หรือ Route Handler (ตั้ง cookie ระหว่าง render ไม่ได้)
export async function createSession(accountId: string, role: Role): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  // ล้าง session ที่หมดอายุไปพร้อมกัน ตารางจะได้ไม่โตเรื่อยๆ
  await Promise.all([
    prisma.session.create({
      data: { tokenHash: hashToken(token), accountId, role, expiresAt: new Date(now + SESSION_MAX_AGE * 1000) },
    }),
    prisma.session.deleteMany({ where: { expiresAt: { lt: new Date(now) } } }),
  ]);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

// logout: ลบแถวใน DB ด้วย cookie ที่ถูกขโมยไปจึงใช้ต่อไม่ได้
export async function deleteSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  store.delete(SESSION_COOKIE);
}

// ทุก session ของบัญชีนี้หลุดทันที: เรียกหลังแก้ข้อมูลบัญชี (ชื่อ เลขบัตร รหัสผ่าน role)
export async function revokeSessions(accountId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { accountId } });
}
