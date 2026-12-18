import { prisma } from "@/src/lib/prisma";
import { revokeSessions } from "@/src/lib/auth/session";
import { encryptCitizenId, hashCitizenId, normalizeCitizenId } from "@/src/lib/crypto/citizen-id";
import { cleanThai } from "@/src/lib/accounts/parse-rows";
import { checkId, fail, isDuplicate, nullIfNotFound, requireAdmin, type Failure } from "@/src/lib/accounts/managers";
import { audit } from "@/src/lib/audit";
import { CLEAR_STUDENTS_CONFIRM } from "@/src/lib/domain";

export type StudentResult = { ok: true } | Failure;

const WHAT = "จัดการบัญชีนักเรียน";
export const NOT_FOUND = "ไม่พบบัญชีนักเรียนนี้ อาจถูกลบไปแล้ว";
const DUPLICATE = "รหัสนักเรียนหรือเลขประจำตัวประชาชนนี้มีในระบบแล้ว";

type Student = {
  studentCode: string;
  namePrefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  classroom: string;
  rollNumber: number;
  citizenIdEncrypted: string;
  citizenIdHash: string;
};

// เลขในช่วง min-max จากค่าที่เป็นข้อความ (ช่องกรอก/react-select ส่งมาเป็น string)
function intIn(value: unknown, min: number, max: number): number | null {
  const n = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

// { student_code, citizen_id, name_prefix, first_name, last_name, grade, room, roll_number }: ใช้ทั้งตอนสร้างและแก้ไข
function checkStudent(input: Record<string, unknown>): Failure | Student {
  const { student_code, citizen_id, name_prefix, first_name, last_name } = input;
  if (
    typeof student_code !== "string" || typeof citizen_id !== "string" || typeof name_prefix !== "string" ||
    typeof first_name !== "string" || typeof last_name !== "string"
  )
    return fail(400, "ข้อมูลไม่ครบ");
  const studentCode = student_code.trim();
  // ล้าง "เเ" และช่องว่างซ้อนแบบเดียวกับตอนนำเข้า
  const namePrefix = cleanThai(name_prefix);
  const firstName = cleanThai(first_name);
  const lastName = cleanThai(last_name);
  if (!studentCode || !namePrefix || !firstName || !lastName) return fail(400, "ข้อมูลไม่ครบ");
  if (studentCode.length > 20) return fail(400, "รหัสนักเรียนยาวเกินไป");
  if (firstName.length > 128 || lastName.length > 128) return fail(400, "ชื่อหรือนามสกุลยาวเกินไป");
  const citizenId = normalizeCitizenId(citizen_id);
  if (!citizenId) return fail(400, "เลขประจำตัวประชาชนไม่ถูกต้อง");
  const grade = intIn(input.grade, 1, 6);
  const room = intIn(input.room, 1, 10);
  if (!grade || !room) return fail(400, "กรุณาเลือกชั้นและห้อง");
  const rollNumber = intIn(input.roll_number, 1, 999);
  if (!rollNumber) return fail(400, "เลขที่ไม่ถูกต้อง");
  return {
    studentCode, namePrefix, firstName, lastName,
    fullName: `${namePrefix}${firstName} ${lastName}`,
    // รูปแบบเดียวกับไฟล์นำเข้า: "ม.6/9" เก็บเป็น "6/9"
    classroom: `${grade}/${room}`,
    rollNumber,
    citizenIdEncrypted: encryptCitizenId(citizenId),
    citizenIdHash: hashCitizenId(citizenId),
  };
}

// สร้างบัญชีนักเรียนทีละคน (เข้าสู่ระบบด้วยรหัสนักเรียน + เลขบัตร) เรียกได้เฉพาะ admin
export async function createStudent(input: unknown): Promise<StudentResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const student = checkStudent((input ?? {}) as Record<string, unknown>);
  if ("ok" in student) return student;

  try {
    const { id } = await prisma.account.create({ data: { role: "student", ...student }, select: { id: true } });
    await audit("account.create", id, { role: "student", fullName: student.fullName, studentCode: student.studentCode });
    return { ok: true };
  } catch (e) {
    if (isDuplicate(e)) return fail(409, DUPLICATE);
    throw e;
  }
}

// ทุก UPDATE/DELETE มี role: "student" ใน where: ส่ง id ของบัญชี role อื่นมาจะไม่โดนแตะ
// { id, ...ช่องเดียวกับ createStudent }: เขียนทับทุกช่องรวมเลขบัตร
export async function updateStudent(input: unknown): Promise<StudentResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const fields = (input ?? {}) as Record<string, unknown>;
  const id = checkId(fields.id);
  if (typeof id !== "string") return id;
  const student = checkStudent(fields);
  if ("ok" in student) return student;

  try {
    const { count } = await prisma.account.updateMany({ where: { id, role: "student" }, data: student });
    if (count !== 1) return fail(404, NOT_FOUND);
    await revokeSessions(id);
    await audit("account.update", id, { role: "student", fullName: student.fullName, studentCode: student.studentCode });
    return { ok: true };
  } catch (e) {
    if (isDuplicate(e)) return fail(409, DUPLICATE);
    throw e;
  }
}

export async function deleteStudent(id: unknown): Promise<StudentResult> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;

  const checked = checkId(id);
  if (typeof checked !== "string") return checked;
  const deleted = await prisma.account
    .delete({ where: { id: checked, role: "student" }, select: { fullName: true, studentCode: true } })
    .catch(nullIfNotFound);
  if (!deleted) return fail(404, NOT_FOUND);
  await audit("account.delete", checked, { role: "student", ...deleted });
  return { ok: true };
}

// ขึ้นปีการศึกษาใหม่: ลบบัญชีนักเรียนทั้งหมดแล้ว admin นำเข้าไฟล์รายชื่อใหม่ (session ของนักเรียนถูกลบตาม cascade)
// confirm ต้องตรงกับที่ admin พิมพ์ในหน้าจอ: กันการเรียกโดยไม่ตั้งใจ (เช่นบั๊กฝั่ง client) ไม่ใช่เรื่องสิทธิ์ (requireAdmin เช็คแล้ว)
export async function deleteAllStudents(confirm: unknown): Promise<{ ok: true; count: number } | Failure> {
  const denied = await requireAdmin(WHAT);
  if (denied) return denied;
  if (confirm !== CLEAR_STUDENTS_CONFIRM) return fail(400, `กรุณาพิมพ์ "${CLEAR_STUDENTS_CONFIRM}" เพื่อยืนยัน`);

  const { count } = await prisma.account.deleteMany({ where: { role: "student" } });
  await audit("account.delete_all_students", null, { count });
  return { ok: true, count };
}
