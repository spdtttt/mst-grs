import { headers } from "next/headers";
import { prisma } from "@/src/lib/prisma";
import { createSession } from "@/src/lib/auth/session";
import { hashCitizenId, normalizeCitizenId } from "@/src/lib/crypto/citizen-id";
import { hashPassword, verifyPassword } from "@/src/lib/crypto/password";
import { isRole, type Role } from "@/src/lib/domain";
import { audit } from "@/src/lib/audit";

// ข้อความเดียวทุกกรณีที่เข้าไม่ได้: ไม่บอกว่าบัญชีมีอยู่หรือไม่ หรือผิดที่ช่องไหน
const INVALID = "ข้อมูลเข้าสู่ระบบไม่ถูกต้อง";

const ACCOUNT_SELECT = {
  id: true,
  role: true,
  fullName: true,
  citizenIdHash: true,
  password: true,
  extraRoles: { select: { role: true } },
} as const;

type LoginAccount = {
  id: string;
  role: Role;
  fullName: string;
  citizenIdHash: string | null;
  password: string | null;
  extraRoles: { role: Role }[];
};

function hasRole(account: LoginAccount, role: Role): boolean {
  return account.role === role || account.extraRoles.some((r) => r.role === role);
}

// ใช้ตอนหาบัญชีไม่เจอ: ให้ใช้เวลาพอๆ กับตรวจรหัสผ่านจริง เดาจากเวลาตอบไม่ได้ว่าบัญชีมีอยู่ไหม
async function burnPasswordCheck(password: string): Promise<false> {
  await hashPassword(password);
  return false;
}

// student: identifier = รหัสนักเรียน, password = เลขบัตรประชาชน
async function checkStudent(identifier: string, password: string): Promise<LoginAccount | null> {
  const citizenId = normalizeCitizenId(password, false);
  if (!citizenId) return null;
  const account = await prisma.account.findUnique({ where: { studentCode: identifier }, select: ACCOUNT_SELECT });
  return account?.citizenIdHash === hashCitizenId(citizenId) ? account : null;
}

// teacher, academic, admin: identifier = เลขบัตรประชาชน (ไม่ตรวจ check digit เหมือนตอนนำเข้าครู), password = รหัสผ่าน
// manager: identifier = username, password = รหัสผ่าน
async function checkPassword(role: Role, identifier: string, password: string): Promise<LoginAccount | null> {
  const citizenId = role === "manager" ? null : normalizeCitizenId(identifier, false);
  if (role !== "manager" && !citizenId) return null;
  const account = await prisma.account.findUnique({
    where: citizenId ? { citizenIdHash: hashCitizenId(citizenId) } : { username: identifier },
    select: ACCOUNT_SELECT,
  });
  // ครูที่ยังไม่ได้ลงทะเบียน (password เป็น null) เข้าไม่ได้จนกว่าจะตั้งรหัสผ่าน
  const ok = account?.password ? await verifyPassword(password, account.password) : await burnPasswordCheck(password);
  return ok ? account : null;
}

// login ผิดได้ 5 ครั้งใน 10 นาที ต่อคู่ IP + บัญชีที่พิมพ์: คนอื่นที่ใช้ IP เดียวกัน (NAT ของโรงเรียน) ไม่โดนล็อกไปด้วย
const MAX_FAILED = 5;
const WINDOW_MS = 10 * 60 * 1000;

// IP จาก x-forwarded-for เชื่อได้เพราะ Vercel เขียนทับเอง: ถ้าย้ายไป host อื่นต้องเช็คว่า proxy ทำแบบเดียวกัน
// เลขบัตรแปลงเป็นรูปเดียวกับตอนค้นบัญชี ใส่ขีดหรือเว้นวรรคเลี่ยงตัวนับไม่ได้ และ HMAC ทั้งก้อนเพื่อไม่เก็บเลขบัตรกับ IP ตรงๆ
async function attemptKey(role: Role, id: string): Promise<string> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const who = role === "student" || role === "manager" ? id : (normalizeCitizenId(id, false) ?? id);
  return hashCitizenId(`${ip}|${who}`);
}

export type SignInResult = { ok: true; role: Role } | { ok: false; status: 400 | 401 | 429; message: string };

const LOCKED: SignInResult = { ok: false, status: 429, message: "เข้าสู่ระบบผิดหลายครั้ง กรุณาลองใหม่ในอีก 10 นาที" };

// ตรวจข้อมูลเข้าสู่ระบบแล้วตั้ง cookie session: เรียกจาก Server Action ของหน้า login
// ไม่มี endpoint JSON แยก: route ที่อ่าน request.json() รับฟอร์ม text/plain จากเว็บอื่นได้ (login CSRF) ส่วน Server Action ตรวจ Origin ให้
// รับ unknown เพราะค่ามาจาก FormData ที่ผู้ใช้ส่งมา
export async function signIn(role: unknown, identifier: unknown, password: unknown): Promise<SignInResult> {
  if (!isRole(role) || typeof identifier !== "string" || typeof password !== "string")
    return { ok: false, status: 400, message: "ข้อมูลไม่ครบ" };
  const id = identifier.trim();
  // จำกัดความยาวก่อนส่งให้ scrypt: กันคนส่งข้อความยาวมากๆ ให้ server ทำงานหนัก
  if (!id || !password || id.length > 64 || password.length > 128)
    return { ok: false, status: 400, message: "ข้อมูลไม่ครบ" };

  const key = await attemptKey(role, id);
  const since = new Date(Date.now() - WINDOW_MS);
  const countRecent = (): Promise<number> => prisma.loginAttempt.count({ where: { key, createdAt: { gte: since } } });

  // โดนล็อกอยู่แล้วจบที่ 1 query ไม่เขียน DB: คนที่ยิงรัวๆ ต้องเปลือง DB น้อยที่สุด ไม่ใช่มากที่สุด
  if ((await countRecent()) >= MAX_FAILED) return LOCKED;

  // บันทึกก่อนตรวจรหัสผ่านแล้วค่อยนับ: ยิงพร้อมกันหลายคำขอจะเห็นแถวของกันและกัน ไม่หลุดผ่านไปทั้งหมด
  const attempt = await prisma.loginAttempt.create({ data: { key }, select: { id: true, key: true } });
  if ((await countRecent()) > MAX_FAILED) {
    // ไม่นับครั้งที่โดนล็อก: ล็อกปลดเองหลังครั้งที่ผิดครบ 10 นาที ไม่ยืดออกไปเรื่อยๆ ถ้ากดซ้ำ
    await prisma.loginAttempt.delete({ where: { id: attempt.id } });
    return LOCKED;
  }

  const account = role === "student" ? await checkStudent(id, password) : await checkPassword(role, id, password);
  if (!account || !hasRole(account, role)) {
    // ไม่เก็บ identifier ที่พิมพ์: อาจเป็นเลขบัตรประชาชน (ดูจำนวนครั้งต่อบัญชีได้จาก login_attempts อยู่แล้ว)
    await audit("auth.sign_in_failed", null, { role }, null);
    return { ok: false, status: 401, message: INVALID };
  }

  // เข้าได้แล้วล้างตัวนับของคู่ IP + บัญชีนี้: ต้องรู้รหัสผ่านจริงถึงมาถึงตรงนี้ได้
  // ล้างแถวเก่าของทุกคนไปพร้อมกันตรงนี้ที่เดียว: ยิงรหัสผิดรัวๆ จะได้ไม่สั่งลบทั้งตารางทุกครั้ง
  await prisma.loginAttempt.deleteMany({ where: { OR: [{ key: attempt.key }, { createdAt: { lt: since } }] } });
  await createSession(account.id, role);
  await audit("auth.sign_in", account.id, { role }, { id: account.id, role, fullName: account.fullName });
  return { ok: true, role };
}
