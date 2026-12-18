import { prisma } from "@/src/lib/prisma";
import { revokeSessions } from "@/src/lib/auth/session";
import { encryptCitizenId, hashCitizenId, normalizeCitizenId } from "@/src/lib/crypto/citizen-id";
import { cleanThai } from "@/src/lib/accounts/parse-rows";
import { checkId, fail, isDuplicate, nullIfNotFound, requireAdmin, type Failure } from "@/src/lib/accounts/managers";
import { audit } from "@/src/lib/audit";
import type { Prisma } from "@/src/generated/prisma/client";

export type TeacherResult = { ok: true } | Failure;

const WHAT = "จัดการบัญชีครู";
export const NOT_FOUND = "ไม่พบบัญชีครูนี้ อาจถูกลบไปแล้ว";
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
    const { id } = await prisma.account.create({ data: { role: "teacher", ...teacher }, select: { id: true } });
    await audit("account.create", id, { role: "teacher", fullName: teacher.fullName });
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
    await audit("account.update", id, { role: "teacher", fullName: teacher.fullName });
    return { ok: true };
  } catch (e) {
    if (isDuplicate(e)) return fail(409, DUPLICATE);
    throw e;
  }
}

// ครูที่เป็นผู้ดูแลระบบด้วย (role เสริม admin): ลบหรือล้างรหัสผ่านจากหน้านี้ไม่ได้
// กันผู้ดูแลกดลบสิทธิ์ของตัวเองหรือของผู้ดูแลอีกคนจากตารางครูโดยไม่ตั้งใจ
const NOT_ADMIN = { extraRoles: { none: { role: "admin" } } } satisfies Prisma.AccountWhereInput;

// UPDATE/DELETE ไม่โดนแถวไหน: บอกให้ชัดว่าเพราะเป็นผู้ดูแลระบบ หรือเพราะไม่มีบัญชีนี้ (query เพิ่มเฉพาะตอนไม่สำเร็จ)
async function notFoundOrAdmin(id: string): Promise<Failure> {
  const admin = await prisma.profileRole.count({ where: { profileId: id, role: "admin" } });
  return admin > 0 ? fail(403, "ครูคนนี้เป็นผู้ดูแลระบบด้วย ลบหรือรีเซ็ตรหัสผ่านจากหน้านี้ไม่ได้") : fail(404, NOT_FOUND);
}

// ล้างรหัสผ่าน: ครูเข้าสู่ระบบไม่ได้จนกว่าจะไปตั้งรหัสผ่านใหม่ที่หน้าลงทะเบียน (registerTeacher รับเฉพาะ password: null)
export async function resetTeacherPassword(id: unknown): Promise<TeacherResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const checked = checkId(id);
  if (typeof checked !== "string") return checked;
  const { count } = await prisma.account.updateMany({
    where: { id: checked, role: "teacher", ...NOT_ADMIN },
    data: { password: null },
  });
  if (count !== 1) return notFoundOrAdmin(checked);
  await revokeSessions(checked);
  await audit("account.reset_password", checked, { role: "teacher" });
  return { ok: true };
}

export async function deleteTeacher(id: unknown): Promise<TeacherResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const checked = checkId(id);
  if (typeof checked !== "string") return checked;
  // grade_records.teacher_ids ผูกครูด้วย id ตอนนำเข้า (ไม่มี foreign key): ลบแล้วสร้างบัญชีชื่อเดิมใหม่ได้ id ใหม่
  // รายการเหล่านั้นจะหายจากหน้าครูเงียบๆ และนำเข้าซ้ำก็ไม่ช่วย (แถวที่มีแล้วถูกข้าม) จึงห้ามลบระหว่างที่ยังมีรายการ
  const records = await prisma.gradeRecord.count({ where: { teacherIds: { has: checked } } });
  if (records > 0) return fail(409, `ครูคนนี้มีรายการผลการเรียนคงค้าง ${records} รายการ ลบบัญชีไม่ได้ (แก้ข้อมูลบัญชีแทนได้)`);
  const deleted = await prisma.account
    .delete({ where: { id: checked, role: "teacher", ...NOT_ADMIN }, select: { fullName: true } })
    .catch(nullIfNotFound);
  if (!deleted) return notFoundOrAdmin(checked);
  await audit("account.delete", checked, { role: "teacher", fullName: deleted.fullName });
  return { ok: true };
}
