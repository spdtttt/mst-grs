// ลำดับแถวของรายการผลการเรียน: เรียงใน JS เพราะ orderBy ของ Prisma เรียง classroom เป็นตัวอักษร ("3/10" มาก่อน "3/2")
// numeric: เทียบกลุ่มตัวเลขเป็นตัวเลข, "03/2" เท่ากับ "3/2" (นำเข้าไม่ตัดเลข 0 นำหน้า)
const rooms = new Intl.Collator("en", { numeric: true });
const text = new Intl.Collator("en");

type OrderFields = { year: string; semester: string; subjectCode: string; classroom: string; rollNumber: number };

// หน้าของครูและไฟล์ที่ครูดาวน์โหลด: ภาคเรียนล่าสุดก่อน แล้ววิชา ห้อง เลขที่
export function compareForTeacher(a: OrderFields, b: OrderFields): number {
  return (
    text.compare(b.year, a.year) ||
    text.compare(b.semester, a.semester) ||
    text.compare(a.subjectCode, b.subjectCode) ||
    rooms.compare(a.classroom, b.classroom) ||
    a.rollNumber - b.rollNumber
  );
}

// ไฟล์เก็บถาวร: ภาคเรียนเก่าก่อน แล้วห้อง เลขที่ วิชา
export function compareForArchive(a: OrderFields, b: OrderFields): number {
  return (
    text.compare(a.year, b.year) ||
    text.compare(a.semester, b.semester) ||
    rooms.compare(a.classroom, b.classroom) ||
    a.rollNumber - b.rollNumber ||
    text.compare(a.subjectCode, b.subjectCode)
  );
}

// หน้ารออนุมัติของฝ่ายวัดผล: วิชา ห้อง เลขที่ เท่ากันหมดจึงให้รายการที่ส่งผลก่อนขึ้นก่อน (ไม่มีเวลา = ท้ายสุด)
export function compareForApproval(
  a: OrderFields & { teacherApprovedAt: Date | null },
  b: OrderFields & { teacherApprovedAt: Date | null },
): number {
  const [aTime, bTime] = [a, b].map((r) => r.teacherApprovedAt?.getTime() ?? Number.MAX_SAFE_INTEGER);
  return (
    text.compare(a.subjectCode, b.subjectCode) ||
    rooms.compare(a.classroom, b.classroom) ||
    a.rollNumber - b.rollNumber ||
    aTime - bTime
  );
}
