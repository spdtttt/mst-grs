import { prisma } from "@/src/lib/prisma";
import { revokeSessions } from "@/src/lib/auth/session";
import { hashPassword } from "@/src/lib/crypto/password";
import { encryptCitizenId, hashCitizenId, normalizeCitizenId } from "@/src/lib/crypto/citizen-id";
import { cleanThai } from "@/src/lib/accounts/parse-rows";
import { checkId, checkPassword, fail, isDuplicate, nullIfNotFound, requireAdmin, type Failure } from "@/src/lib/accounts/managers";
import { audit } from "@/src/lib/audit";
import type { Prisma } from "@/src/generated/prisma/client";

// ฝ่ายวัดผลมี 2 แบบ:
// - ครูที่เป็นฝ่ายวัดผลด้วย: role หลัก teacher + แถว academic ใน profile_roles (ใช้บัญชี/รหัสผ่านเดียวกับตอนเป็นครู)
// - คนใหม่: role หลัก academic, admin ตั้งรหัสผ่านให้ (หน้าลงทะเบียนรับเฉพาะครู)
// getCurrentUser เช็ค role ใน session กับ DB ทุก request: ถอด academic แล้ว session ฝ่ายวัดผลหลุดทันที ส่วน session ครูยังใช้ได้

export type AcademicResult = { ok: true } | Failure;

const WHAT = "จัดการบัญชีฝ่ายวัดผล";
export const NOT_FOUND = "ไม่พบบัญชีฝ่ายวัดผลนี้ อาจถูกถอดออกไปแล้ว";
const DUPLICATE = "เลขประจำตัวประชาชนนี้มีในระบบแล้ว ถ้าเป็นครูให้เลือกจากครูในระบบแทน";

// บัญชีที่เป็นฝ่ายวัดผล ไม่ว่าจะเป็น role หลักหรือ role เสริม
export const IS_ACADEMIC: Prisma.AccountWhereInput = {
  OR: [{ role: "academic" }, { extraRoles: { some: { role: "academic" } } }],
};

type Profile = {
  namePrefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  citizenIdEncrypted: string;
  citizenIdHash: string;
};

// { citizen_id, name_prefix, first_name, last_name }: ใช้ทั้งตอนสร้างและแก้ไข
function checkProfile(input: Record<string, unknown>): Failure | Profile {
  const { citizen_id, name_prefix, first_name, last_name } = input;
  if (typeof citizen_id !== "string" || typeof name_prefix !== "string" || typeof first_name !== "string" || typeof last_name !== "string")
    return fail(400, "ข้อมูลไม่ครบ");
  const namePrefix = cleanThai(name_prefix);
  const firstName = cleanThai(first_name);
  const lastName = cleanThai(last_name);
  if (!namePrefix || !firstName || !lastName) return fail(400, "ข้อมูลไม่ครบ");
  if (namePrefix.length > 64 || firstName.length > 128 || lastName.length > 128) return fail(400, "ข้อมูลยาวเกินไป");
  // ไม่ตรวจ check digit เหมือนครู: ครูที่เป็นฝ่ายวัดผลใช้เลขเดียวกับตอนนำเข้าครู และหน้า login ก็ไม่ตรวจ
  const citizenId = normalizeCitizenId(citizen_id, false);
  if (!citizenId) return fail(400, "เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก");
  return {
    namePrefix, firstName, lastName,
    fullName: `${namePrefix}${firstName} ${lastName}`,
    citizenIdEncrypted: encryptCitizenId(citizenId),
    citizenIdHash: hashCitizenId(citizenId),
  };
}

// ให้ครูที่มีในระบบเป็นฝ่ายวัดผลด้วย
// INSERT ... SELECT คำสั่งเดียว: เช็คว่าเป็นครูจริงและกันซ้ำไปพร้อมกัน (ไม่ต้อง query ก่อนแล้วค่อย insert)
export async function addAcademicTeacher(teacherId: unknown): Promise<AcademicResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const id = checkId(teacherId);
  if (typeof id !== "string") return id;
  const inserted = await prisma.$executeRaw`
    INSERT INTO "profile_roles" ("profile_id", "role")
    SELECT "id", 'academic'::"app_role" FROM "accounts" WHERE "id" = ${id}::uuid AND "role" = 'teacher'
    ON CONFLICT DO NOTHING`;
  if (inserted !== 1) return fail(409, "ไม่พบครูคนนี้ หรือเป็นฝ่ายวัดผลอยู่แล้ว");
  await audit("account.add_academic", id);
  return { ok: true };
}

// เพิ่มคนใหม่ที่ไม่ใช่ครู: { citizen_id, name_prefix, first_name, last_name, password }
export async function createAcademic(input: unknown): Promise<AcademicResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const fields = (input ?? {}) as Record<string, unknown>;
  const profile = checkProfile(fields);
  if ("ok" in profile) return profile;
  const password = checkPassword(fields.password);
  if (typeof password !== "string") return password;

  try {
    const { id } = await prisma.account.create({
      data: { role: "academic", ...profile, password: await hashPassword(password) },
      select: { id: true },
    });
    await audit("account.create", id, { role: "academic", fullName: profile.fullName });
    return { ok: true };
  } catch (e) {
    if (isDuplicate(e)) return fail(409, DUPLICATE);
    throw e;
  }
}

// { id, citizen_id, name_prefix, first_name, last_name, password? }
// ครูที่เป็นฝ่ายวัดผล: แก้ชื่อ/เลขบัตรของบัญชีครูคนเดียวกัน แต่เปลี่ยนรหัสผ่านที่นี่ไม่ได้ (รีเซ็ตที่หน้ารายชื่อครู)
// password ว่าง = ไม่เปลี่ยน
export async function updateAcademic(input: unknown): Promise<AcademicResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const fields = (input ?? {}) as Record<string, unknown>;
  const id = checkId(fields.id);
  if (typeof id !== "string") return id;
  const profile = checkProfile(fields);
  if ("ok" in profile) return profile;
  const newPassword = fields.password === undefined || fields.password === "" ? null : checkPassword(fields.password);
  if (newPassword !== null && typeof newPassword !== "string") return newPassword;

  try {
    // เปลี่ยนรหัสผ่านได้เฉพาะ role หลัก academic: where role: "academic" กันการตั้งรหัสผ่านครูจากหน้านี้
    const { count } =
      newPassword === null
        ? await prisma.account.updateMany({ where: { id, ...IS_ACADEMIC }, data: profile })
        : await prisma.account.updateMany({
            where: { id, role: "academic" },
            data: { ...profile, password: await hashPassword(newPassword) },
          });
    if (count === 1) {
      await revokeSessions(id);
      await audit("account.update", id, { role: "academic", fullName: profile.fullName, passwordChanged: newPassword !== null });
      return { ok: true };
    }
    return newPassword === null ? fail(404, NOT_FOUND) : fail(400, "ครูที่เป็นฝ่ายวัดผลเปลี่ยนรหัสผ่านที่นี่ไม่ได้");
  } catch (e) {
    if (isDuplicate(e)) return fail(409, DUPLICATE);
    throw e;
  }
}

// ถอดเฉพาะบทบาทฝ่ายวัดผล:
// - ครู: ลบแถว academic ใน profile_roles บัญชีครูยังอยู่ เข้าระบบในฐานะครูได้ตามเดิม
// - คนใหม่ (role หลัก academic ไม่มี role อื่น): ไม่เหลือบทบาทให้ใช้ จึงลบบัญชี
export async function removeAcademic(id: unknown): Promise<AcademicResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const checked = checkId(id);
  if (typeof checked !== "string") return checked;
  const extra = await prisma.profileRole
    .delete({ where: { profileId_role: { profileId: checked, role: "academic" } }, select: { account: { select: { fullName: true } } } })
    .catch(nullIfNotFound);
  if (extra) {
    await revokeSessions(checked);
    await audit("account.remove_academic", checked, { fullName: extra.account.fullName });
    return { ok: true };
  }
  const account = await prisma.account
    .delete({ where: { id: checked, role: "academic", extraRoles: { none: {} } }, select: { fullName: true } })
    .catch(nullIfNotFound);
  if (!account) return fail(404, NOT_FOUND);
  await audit("account.delete", checked, { role: "academic", fullName: account.fullName });
  return { ok: true };
}
