import { createHmac, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { prisma } from "@/src/lib/prisma";
import { isRole, type Role } from "@/src/lib/domain";

// studentCode: มีเฉพาะนักเรียน (null สำหรับ role อื่น)
export type User = { id: string; role: Role; fullName: string; studentCode: string | null };

const SESSION_COOKIE = "session";
const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // วินาที

type Session = { sub: string; role: Role; exp: number };

function sign(payload: string): Buffer {
  const secret = Buffer.from(process.env.SESSION_SECRET ?? "", "base64");
  if (secret.length !== 32) throw new Error("SESSION_SECRET ต้องเป็น base64 ขนาด 32 bytes");
  return createHmac("sha256", secret).update(payload).digest();
}

// รูปแบบ cookie: base64url(JSON) + "." + base64url(HMAC)
function encodeSession(session: Session): string {
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload).toString("base64url")}`;
}

// คืน null ถ้า cookie ถูกแก้หรือรูปแบบผิด (วันหมดอายุเช็คใน getCurrentUser)
function decodeSession(value: string): Session | null {
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return null;
  const given = Buffer.from(sig, "base64url");
  const expected = sign(payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<Session>;
    if (typeof s.sub !== "string" || !isRole(s.role) || typeof s.exp !== "number") return null;
    return { sub: s.sub, role: s.role, exp: s.exp };
  } catch {
    return null;
  }
}

// cache: Nav, Top และ page เรียกซ้ำใน request เดียวกัน ให้ query DB ครั้งเดียว
// โหลด account จาก DB ทุก request: ลบบัญชีหรือถอด role แล้วหลุดสิทธิ์ทันที ไม่ต้องรอ cookie หมดอายุ
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = value ? decodeSession(value) : null;
  if (!session) return null;

  const account = await prisma.account.findUnique({
    where: { id: session.sub },
    select: { id: true, role: true, fullName: true, studentCode: true, extraRoles: { select: { role: true } } },
  });
  // role ใน session ต้องเป็น role หลักหรือ role เสริมของบัญชีนี้ (ผู้ใช้หลาย role เลือกได้ทีละ role)
  // เช็คหมดอายุหลัง query DB: partialPrefetching ห้ามอ่าน Date.now() ก่อนข้อมูลที่ไม่ได้ cache
  if (session.exp < Date.now() / 1000) return null;
  if (!account || (account.role !== session.role && !account.extraRoles.some((r) => r.role === session.role)))
    return null;
  return { id: account.id, role: session.role, fullName: account.fullName, studentCode: account.studentCode };
});

// เรียกได้เฉพาะใน Server Function หรือ Route Handler (ตั้ง cookie ระหว่าง render ไม่ได้)
export async function createSession(accountId: string, role: Role): Promise<void> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  (await cookies()).set(SESSION_COOKIE, encodeSession({ sub: accountId, role, exp }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function deleteSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
