import { prisma } from "@/src/lib/prisma";
import { createSession } from "@/src/lib/auth/session";
import { hashCitizenId, normalizeCitizenId } from "@/src/lib/crypto/citizen-id";
import { hashPassword, verifyPassword } from "@/src/lib/crypto/password";
import { isRole, type Role } from "@/src/lib/domain";

// ข้อความเดียวทุกกรณีที่เข้าไม่ได้: ไม่บอกว่าบัญชีมีอยู่หรือไม่ หรือผิดที่ช่องไหน
const INVALID = "ข้อมูลเข้าสู่ระบบไม่ถูกต้อง";

const ACCOUNT_SELECT = {
  id: true,
  role: true,
  citizenIdHash: true,
  password: true,
  extraRoles: { select: { role: true } },
} as const;

type LoginAccount = {
  id: string;
  role: Role;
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

export type SignInResult = { ok: true; role: Role } | { ok: false; status: 400 | 401; message: string };

// ตรวจข้อมูลเข้าสู่ระบบแล้วตั้ง cookie session: ใช้ร่วมกันทั้ง Server Action ของหน้า login และ POST /api/sign-in
// รับ unknown เพราะค่ามาจาก FormData หรือ JSON ที่ผู้ใช้ส่งมา
export async function signIn(role: unknown, identifier: unknown, password: unknown): Promise<SignInResult> {
  if (!isRole(role) || typeof identifier !== "string" || typeof password !== "string")
    return { ok: false, status: 400, message: "ข้อมูลไม่ครบ" };
  const id = identifier.trim();
  // จำกัดความยาวก่อนส่งให้ scrypt: กันคนส่งข้อความยาวมากๆ ให้ server ทำงานหนัก
  if (!id || !password || id.length > 64 || password.length > 128)
    return { ok: false, status: 400, message: "ข้อมูลไม่ครบ" };

  // shortcut: ยังไม่จำกัดจำนวนครั้งที่ login ผิด ทำให้เดารหัสผ่านซ้ำๆ ได้, เพิ่ม rate limit ก่อนเปิดใช้จริง
  const account = role === "student" ? await checkStudent(id, password) : await checkPassword(role, id, password);
  if (!account || !hasRole(account, role)) return { ok: false, status: 401, message: INVALID };

  await createSession(account.id, role);
  return { ok: true, role };
}
