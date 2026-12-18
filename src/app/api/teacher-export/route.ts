import { getCurrentUser } from "@/src/lib/auth/session";
import { bangkokToday, checkSystemOpen } from "@/src/lib/open-period";
import { prisma } from "@/src/lib/prisma";
import { REPORT_HEADERS, buildArchiveXlsx } from "@/src/lib/grade-archive";
import { audit } from "@/src/lib/audit";

// ดาวน์โหลด .xlsx ของรายการที่แก้เสร็จแล้ว (completed) ของครูที่ login อยู่เท่านั้น: อ่านอย่างเดียว ไม่ลบรายการ
// ลำดับแถวเดียวกับหน้า /teacher/export
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return new Response("กรุณาเข้าสู่ระบบ", { status: 401 });
  if (user.role !== "teacher") return new Response("เฉพาะคุณครูผู้สอนเท่านั้น", { status: 403 });
  if (await checkSystemOpen(user.role)) return new Response("ระบบปิดอยู่", { status: 403 });

  const records = await prisma.gradeRecord.findMany({
    where: { teacherIds: { has: user.id }, process: "completed" },
    orderBy: [{ year: "desc" }, { semester: "desc" }, { subjectCode: "asc" }, { classroom: "asc" }, { rollNumber: "asc" }],
  });
  await audit("grade.export", null, { rows: records.length });
  const name = `ผลการเรียนที่แก้แล้ว_${bangkokToday()}.xlsx`;
  // filename* (RFC 5987) สำหรับชื่อภาษาไทย, filename สำรองสำหรับเบราว์เซอร์ที่ไม่รองรับ
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  // Buffer.from: type ของ Uint8Array<ArrayBufferLike> ใช้เป็น body ของ Response ไม่ได้ (tsc)
  return new Response(Buffer.from(buildArchiveXlsx(records, REPORT_HEADERS)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="completed-grades.xlsx"; filename*=UTF-8''${encoded}`,
      "Cache-Control": "private, no-store",
    },
  });
}
