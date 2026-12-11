import { normalizeCitizenId } from "@/src/lib/crypto/citizen-id";

export type ImportRole = "student" | "teacher";

// ตำแหน่งในไฟล์: ชื่อ sheet และเลขแถว (แถว 1 คือหัวตาราง)
export type RowPosition = { sheet: string; row: number };

export type SheetRow = RowPosition & { cells: Record<string, unknown> };

export type AccountRow = RowPosition & {
  citizenId: string;
  namePrefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  studentCode: string | null;
  classroom: string | null;
  rollNumber: number | null;
  learningSubjectGroup: string | null;
};

export type RowError = RowPosition & { message: string };

export const IMPORT_HEADERS: Record<ImportRole, string[]> = {
  student: ["เลขประจำตัวประชาชน", "รหัสนักเรียน", "คำนำหน้าชื่อ", "ชื่อ", "นามสกุล", "ชั้น/ห้อง", "เลขที่"],
  teacher: ["รหัสผู้ใช้", "ผู้ใช้", "กลุ่มสาระการเรียนรู้"],
};

// เรียงยาวไปสั้น: "นางสาว" ต้องเจอก่อน "นาง"
export const TEACHER_PREFIXES = ["ว่าที่ร้อยตรีหญิง", "ว่าที่ร้อยตรี", "ว่าที่ ร.ต.หญิง", "ว่าที่ ร.ต.", "นางสาว", "นาง", "นาย", "ดร."];

// "เเ" (สระเอสองตัว) ที่พิมพ์แทน "แ" และช่องว่างซ้อน
export function cleanThai(value: string): string {
  return value.replace(/เเ/g, "แ").replace(/\s+/g, " ").trim();
}

// "102  นางสาวนันทวัน  จันทร์คง" -> { namePrefix: "นางสาว", firstName: "นันทวัน", lastName: "จันทร์คง" }
export function splitTeacherName(value: string): { namePrefix: string; firstName: string; lastName: string } | null {
  const name = cleanThai(value.replace(/[0-9๐-๙]/g, ""));
  const namePrefix = TEACHER_PREFIXES.find((p) => name.startsWith(p));
  if (!namePrefix) return null;
  const [firstName, ...rest] = name.slice(namePrefix.length).trim().split(" ");
  if (!firstName || rest.length === 0) return null;
  return { namePrefix, firstName, lastName: rest.join(" ") };
}

function parseStudent(cell: (h: string) => string, pos: RowPosition): AccountRow | string {
  const citizenId = normalizeCitizenId(cell("เลขประจำตัวประชาชน"));
  if (!citizenId) return "เลขประจำตัวประชาชนไม่ถูกต้อง";
  const studentCode = cell("รหัสนักเรียน").trim();
  const namePrefix = cleanThai(cell("คำนำหน้าชื่อ"));
  const firstName = cleanThai(cell("ชื่อ"));
  const lastName = cleanThai(cell("นามสกุล"));
  // "ม.6/9" -> "6/9"
  const rawClassroom = cleanThai(cell("ชั้น/ห้อง")).replace(/^ม\.?\s*/, "");
  const rollNumber = Number(cell("เลขที่").trim());
  if (!studentCode || !namePrefix || !firstName || !lastName || !rawClassroom) return "ข้อมูลไม่ครบ";
  // ช่วงเดียวกับฟอร์มแก้ไข (checkStudent ใน students.ts): ชั้น 1-6 ห้อง 1-10 เลขที่ 1-999 ไม่งั้นแก้นักเรียนคนนี้ผ่านฟอร์มไม่ได้
  const [, grade, room] = rawClassroom.match(/^(\d+)\s*\/\s*(\d+)$/) ?? [];
  const classroom = `${Number(grade)}/${Number(room)}`;
  if (!/^[1-6]\/([1-9]|10)$/.test(classroom)) return "ชั้น/ห้องต้องเป็น ม.1-6 ห้อง 1-10 เช่น ม.6/9";
  if (!Number.isInteger(rollNumber) || rollNumber < 1 || rollNumber > 999) return "เลขที่ต้องเป็นตัวเลข 1-999";
  return {
    ...pos, citizenId, namePrefix, firstName, lastName,
    fullName: `${namePrefix}${firstName} ${lastName}`,
    studentCode, classroom, rollNumber, learningSubjectGroup: null,
  };
}

function parseTeacher(cell: (h: string) => string, pos: RowPosition): AccountRow | string {
  const citizenId = normalizeCitizenId(cell("รหัสผู้ใช้"), false);
  if (!citizenId) return "รหัสผู้ใช้ (เลขประจำตัวประชาชน) ไม่ถูกต้อง";
  const name = splitTeacherName(cell("ผู้ใช้"));
  if (!name) return "แยกคำนำหน้า ชื่อ นามสกุล จากคอลัมน์ผู้ใช้ไม่ได้";
  const learningSubjectGroup = cleanThai(cell("กลุ่มสาระการเรียนรู้"));
  if (!learningSubjectGroup) return "ไม่มีกลุ่มสาระการเรียนรู้";
  return {
    ...pos, citizenId, ...name,
    fullName: `${name.namePrefix}${name.firstName} ${name.lastName}`,
    studentCode: null, classroom: null, rollNumber: null, learningSubjectGroup,
  };
}

// ตรวจและแปลงทุกแถว: มี error แถวเดียวก็ไม่บันทึกทั้งไฟล์ (route เป็นคนตัดสิน)
export function parseAccountRows(
  role: ImportRole,
  rows: SheetRow[],
): { accounts: AccountRow[]; errors: RowError[] } {
  const accounts: AccountRow[] = [];
  const errors: RowError[] = [];
  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();

  for (const { cells, ...pos } of rows) {
    const cell = (h: string): string => String(cells[h] ?? "");
    const result = role === "student" ? parseStudent(cell, pos) : parseTeacher(cell, pos);
    if (typeof result === "string") {
      errors.push({ ...pos, message: result });
    } else if (seenIds.has(result.citizenId)) {
      errors.push({ ...pos, message: "เลขประจำตัวประชาชนซ้ำกับแถวก่อนหน้าในไฟล์" });
    } else if (result.studentCode && seenCodes.has(result.studentCode)) {
      errors.push({ ...pos, message: "รหัสนักเรียนซ้ำกับแถวก่อนหน้าในไฟล์" });
    } else {
      seenIds.add(result.citizenId);
      if (result.studentCode) seenCodes.add(result.studentCode);
      accounts.push(result);
    }
  }
  return { accounts, errors };
}
