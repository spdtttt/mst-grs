import * as XLSX from "xlsx";
import { prisma } from "@/src/lib/prisma";
import { GRADE_HEADERS } from "@/src/lib/grade-records";
import { bangkokToday, getOpenPeriod } from "@/src/lib/open-period";
import { getAccessToken, uploadXlsxToDrive } from "@/src/lib/google-drive";
import { deleteObjects } from "@/src/lib/r2";
import type { GradeRecord } from "@/src/generated/prisma/client";

// เลขคงที่ของ advisory lock งานนี้: Schedules ส่งรอบเดียวกันซ้ำหรือรันซ้อนกันได้ ให้ทำทีละรอบ
const ARCHIVE_LOCK = 7_260_001;
const IMPORTED_AT = "วันที่นำเข้า";
const NEW_GRADE = "ผลการเรียนหลังแก้";
const STEP_AT = ["วันที่ยื่นคำร้อง", "วันที่มอบหมายครู", "วันที่ส่งงาน", "วันที่ครูอนุมัติ", "วันที่แก้ไขเสร็จ"] as const;
const TEACHER_IDS = "รหัสบัญชีครูผู้สอน";
// ไฟล์ที่ครูดาวน์โหลด (หน้า /teacher/export): ไม่มีคอลัมน์ภายในระบบ (วันที่นำเข้า, รหัสบัญชีครู)
export const REPORT_HEADERS = [...GRADE_HEADERS, NEW_GRADE, ...STEP_AT];
const HEADERS = [...REPORT_HEADERS, IMPORTED_AT, TEACHER_IDS];

// หัวคอลัมน์และลำดับเดียวกับไฟล์นำเข้า (GRADE_HEADERS): เอาไฟล์นี้นำเข้ากลับผ่านหน้า admin/import ได้
// คอลัมน์ที่ไม่ได้อยู่ใน GRADE_HEADERS ต่อท้าย: ตอนนำเข้าคอลัมน์เกินถูกข้าม
// headers: คอลัมน์ที่จะใส่ในไฟล์ ตามลำดับ (ค่าเริ่มต้น = ไฟล์เก็บถาวรขึ้น Google Drive ครบทุกคอลัมน์)
export function buildArchiveXlsx(records: GradeRecord[], headers: string[] = HEADERS): Uint8Array {
  const dateTime = new Intl.DateTimeFormat("th-TH", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Bangkok" });
  const rows = records.map((r) => {
    const cells: Record<string, string | number> = {
      "รหัสวิชา": r.subjectCode,
      "ชื่อวิชา": r.subjectName,
      "หน่วยกิต": r.credit,
      "ชั้น/ห้อง": r.classroom,
      // "1.ชื่อ 2.ชื่อ" แบบไฟล์ของโรงเรียน: splitTeachers แยกกลับได้
      "ครูผู้สอน": r.teachers.map((t, i) => `${i + 1}.${t}`).join(" "),
      "เลขประจำตัว": r.studentCode,
      "ชื่อ-นามสกุล": r.studentName,
      "เลขที่": r.rollNumber,
      "ปีการศึกษา": r.year,
      "ภาคเรียนที่": r.semester,
      "ผลการเรียน": r.originalGrade,
      [NEW_GRADE]: r.newGrade ?? "",
      ...Object.fromEntries(
        [r.requestedAt, r.assignedAt, r.submittedAt, r.teacherApprovedAt, r.completedAt].map((d, i) => [STEP_AT[i], d ? dateTime.format(d) : ""]),
      ),
      [IMPORTED_AT]: dateTime.format(r.createdAt),
      // id ในบัญชี ลำดับเดียวกับ "ครูผู้สอน" (นำเข้ากลับไม่ได้ใช้: ระบุตัวจากชื่อใหม่)
      [TEACHER_IDS]: r.teacherIds.join(" "),
    };
    return headers.map((h) => cells[h]);
  });
  const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "completed");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Uint8Array;
}

// งานรายวัน (src/app/api/archive-grades/route.ts): หลังวันสุดท้ายของช่วงเปิดระบบ เอาแถว completed ขึ้น Google Drive แล้วลบออกจากตาราง
// ลบเฉพาะหลังอัปโหลดสำเร็จและขนาดไฟล์บน Drive ตรงแล้ว, ลบกับบันทึกผลอยู่ใน transaction เดียว: พังตรงไหนก็ไม่มีแถวหาย รอบพรุ่งนี้ลองใหม่
// คืนข้อความสรุปสำหรับ log
export async function runGradeArchive(): Promise<string> {
  let closeDate: string | null = null;
  try {
    // ขอ token ทุกรอบแม้ยังไม่ถึงเวลาเก็บ: refresh token ไม่หมดอายุเพราะไม่ได้ใช้ และรู้ตั้งแต่เนิ่นๆ ถ้าการเชื่อมต่อพัง
    const accessToken = await getAccessToken();
    const period = await getOpenPeriod();
    if (!period || bangkokToday() <= period.closeDate) return "ยังไม่ถึงเวลาเก็บถาวร";
    closeDate = period.closeDate;
    const closeDay = new Date(`${period.closeDate}T00:00:00Z`);
    // key ของไฟล์แนบใน R2 ของแถวที่ลบ: ลบหลัง transaction commit แล้วเท่านั้น (rollback แล้วไฟล์ต้องยังอยู่)
    const fileKeys: string[] = [];

    const summary = await prisma.$transaction(
      async (tx) => {
        const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(${ARCHIVE_LOCK}) AS locked`;
        if (!locked) return "มีอีกรอบกำลังเก็บถาวรอยู่";
        const done = await tx.gradeArchive.findFirst({ where: { success: true, closeDate: closeDay }, select: { id: true } });
        if (done) return `ช่วงที่ปิดวันที่ ${period.closeDate} เก็บถาวรไปแล้ว`;

        const records = await tx.gradeRecord.findMany({
          where: { process: "completed" },
          orderBy: [{ year: "asc" }, { semester: "asc" }, { classroom: "asc" }, { rollNumber: "asc" }, { subjectCode: "asc" }],
        });
        if (records.length === 0) {
          await tx.gradeArchive.create({ data: { success: true, closeDate: closeDay, rowCount: 0 } });
          return "ไม่มีรายการที่เรียบร้อยแล้ว ไม่ได้สร้างไฟล์";
        }

        const fileName = `ปิดระบบ_${period.closeDate}.xlsx`;
        const file = await uploadXlsxToDrive(accessToken, fileName, buildArchiveXlsx(records));
        // process: "completed" ซ้ำใน where: แถวที่ถูกเปลี่ยนสถานะระหว่างนี้ไม่โดนลบ
        const files = await tx.gradeAssignmentFile.findMany({
          where: { assignment: { gradeRecord: { id: { in: records.map((r) => r.id) }, process: "completed" } } },
          select: { key: true },
        });
        // การแจ้งเตือนที่ลิงก์ไปหน้างานของแถวที่จะลบ: เก็บถาวรแล้วกดเข้าไปจะเจอ 404
        const assignments = await tx.gradeAssignment.findMany({
          where: { gradeRecord: { id: { in: records.map((r) => r.id) }, process: "completed" } },
          select: { id: true },
        });
        const { count } = await tx.gradeRecord.deleteMany({
          where: { id: { in: records.map((r) => r.id) }, process: "completed" },
        });
        await tx.notification.deleteMany({ where: { href: { in: assignments.map((a) => `/std/assignments/${a.id}`) } } });
        fileKeys.push(...files.map((f) => f.key));
        await tx.gradeArchive.create({
          data: { success: true, closeDate: closeDay, rowCount: count, fileName, driveFileUrl: file.url },
        });
        return `เก็บถาวร ${count} รายการไปที่ ${fileName}`;
      },
      // อัปโหลดไฟล์อยู่ใน transaction: เผื่อเวลาให้ Drive ตอบ (ค่าเริ่มต้นของ Prisma คือ 5 วินาที)
      { timeout: 120_000, maxWait: 10_000 },
    );
    await deleteObjects(fileKeys);
    return summary;
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    // บันทึก error ไม่ได้ (เช่น DB ล่ม) ก็ยัง throw error ต้นเหตุ ไม่ให้ error ตัวหลังกลบ
    await prisma.gradeArchive
      .create({ data: { success: false, closeDate: closeDate ? new Date(`${closeDate}T00:00:00Z`) : null, error: message } })
      .catch((logError: unknown) => console.error("[archive-grades] บันทึก error ลง DB ไม่ได้", logError));
    throw e;
  }
}
