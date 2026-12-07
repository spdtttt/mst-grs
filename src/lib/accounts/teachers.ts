import { prisma } from "@/src/lib/prisma";
import { revokeSessions } from "@/src/lib/auth/session";
import { decryptCitizenId, encryptCitizenId, hashCitizenId, normalizeCitizenId } from "@/src/lib/crypto/citizen-id";
import { cleanThai } from "@/src/lib/accounts/parse-rows";
import { checkId, fail, isDuplicate, requireAdmin, type Failure } from "@/src/lib/accounts/managers";

export type TeacherResult = { ok: true } | Failure;

const WHAT = "จัดการบัญชีครู";
const NOT_FOUND = "ไม่พบบัญชีครูนี้ อาจถูกลบไปแล้ว";
const DUPLICATE = "เลขประจำตัวประชาชนนี้มีในระบบแล้ว";

type Teacher = {
  namePrefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  learningSubjectGroup: string;
  citizenIdEncrypted: string;
  citizenIdHash: string;
};

// { citizen_id, name_prefix, first_name, last_name, learning_subject_group }: ใช้ทั้งตอนสร้างและแก้ไข
function checkTeacher(input: Record<string, unknown>): Failure | Teacher {
  const { citizen_id, name_prefix, first_name, last_name, learning_subject_group } = input;
  if (
    typeof citizen_id !== "string" || typeof name_prefix !== "string" || typeof first_name !== "string" ||
    typeof last_name !== "string" || typeof learning_subject_group !== "string"
  )
    return fail(400, "ข้อมูลไม่ครบ");
  // ล้าง "เเ" และช่องว่างซ้อนแบบเดียวกับตอนนำเข้า: หน้าลงทะเบียนเทียบชื่อหลัง cleanThai
  const namePrefix = cleanThai(name_prefix);
  const firstName = cleanThai(first_name);
  const lastName = cleanThai(last_name);
  const learningSubjectGroup = cleanThai(learning_subject_group);
  if (!namePrefix || !firstName || !lastName || !learningSubjectGroup) return fail(400, "ข้อมูลไม่ครบ");
  if (firstName.length > 128 || lastName.length > 128 || learningSubjectGroup.length > 128)
    return fail(400, "ข้อมูลยาวเกินไป");
  // ไม่ตรวจ check digit เหมือนตอนนำเข้าและลงทะเบียนครู: เลขของครูบางคนไม่ผ่าน check digit
  const citizenId = normalizeCitizenId(citizen_id, false);
  if (!citizenId) return fail(400, "เลขประจำตัวประชาชนต้องเป็นตัวเลข 13 หลัก");
  return {
    namePrefix, firstName, lastName, learningSubjectGroup,
    fullName: `${namePrefix}${firstName} ${lastName}`,
    citizenIdEncrypted: encryptCitizenId(citizenId),
    citizenIdHash: hashCitizenId(citizenId),
  };
}

// สร้างบัญชีครูโดยไม่มีรหัสผ่าน: ครูตั้งรหัสผ่านเองที่หน้าลงทะเบียน (/register) แบบเดียวกับครูที่นำเข้าจากไฟล์
export async function createTeacher(input: unknown): Promise<TeacherResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const teacher = checkTeacher((input ?? {}) as Record<string, unknown>);
  if ("ok" in teacher) return teacher;

  try {
    await prisma.account.create({ data: { role: "teacher", ...teacher } });
    return { ok: true };
  } catch (e) {
    if (isDuplicate(e)) return fail(409, DUPLICATE);
    throw e;
  }
}

// ทุก UPDATE/DELETE มี role: "teacher" ใน where: ส่ง id ของบัญชี role อื่นมาจะไม่โดนแตะ
// { id, ...ช่องเดียวกับ createTeacher }: รหัสผ่านไม่เปลี่ยน
export async function updateTeacher(input: unknown): Promise<TeacherResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const fields = (input ?? {}) as Record<string, unknown>;
  const id = checkId(fields.id);
  if (typeof id !== "string") return id;
  const teacher = checkTeacher(fields);
  if ("ok" in teacher) return teacher;

  try {
    const { count } = await prisma.account.updateMany({ where: { id, role: "teacher" }, data: teacher });
    if (count !== 1) return fail(404, NOT_FOUND);
    await revokeSessions(id);
    return { ok: true };
  } catch (e) {
    if (isDuplicate(e)) return fail(409, DUPLICATE);
    throw e;
  }
}

// ล้างรหัสผ่าน: ครูเข้าสู่ระบบไม่ได้จนกว่าจะไปตั้งรหัสผ่านใหม่ที่หน้าลงทะเบียน (registerTeacher รับเฉพาะ password: null)
export async function resetTeacherPassword(id: unknown): Promise<TeacherResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const checked = checkId(id);
  if (typeof checked !== "string") return checked;
  const { count } = await prisma.account.updateMany({ where: { id: checked, role: "teacher" }, data: { password: null } });
  if (count !== 1) return fail(404, NOT_FOUND);
  await revokeSessions(checked);
  return { ok: true };
}

export async function deleteTeacher(id: unknown): Promise<TeacherResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const checked = checkId(id);
  if (typeof checked !== "string") return checked;
  const { count } = await prisma.account.deleteMany({ where: { id: checked, role: "teacher" } });
  return count === 1 ? { ok: true } : fail(404, NOT_FOUND);
}

// เลขบัตรของครูคนเดียว ให้ฟอร์มแก้ไขแสดงค่าเดิม: ไม่ส่งเลขบัตรของครูทุกคนไปกับตาราง
export async function getTeacherCitizenId(id: unknown): Promise<{ ok: true; citizenId: string } | Failure> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const checked = checkId(id);
  if (typeof checked !== "string") return checked;
  const account = await prisma.account.findFirst({
    where: { id: checked, role: "teacher" },
    select: { citizenIdEncrypted: true },
  });
  if (!account) return fail(404, NOT_FOUND);
  return { ok: true, citizenId: account.citizenIdEncrypted ? decryptCitizenId(account.citizenIdEncrypted) : "" };
}
