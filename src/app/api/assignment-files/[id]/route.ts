import { getCurrentUser } from "@/src/lib/auth/session";
import { checkSystemOpen } from "@/src/lib/open-period";
import { prisma } from "@/src/lib/prisma";
import { presignDownload } from "@/src/lib/r2";
import type { Prisma } from "@/src/generated/prisma/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ดาวน์โหลดไฟล์แนบของงาน: เช็คสิทธิ์ทุกครั้งแล้ว redirect ไป signed URL อายุ 1 นาที (ลิงก์ในหน้าเว็บจึงไม่หมดอายุ)
// นักเรียน: งานของรายการตัวเอง, ครู: รายการที่ตัวเองเป็นครูผู้สอน, ไม่มีสิทธิ์หรือไม่มีไฟล์ได้ 404 เหมือนกัน
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return new Response("กรุณาเข้าสู่ระบบ", { status: 401 });
  if (await checkSystemOpen(user.role)) return new Response("ระบบปิดอยู่", { status: 403 });
  const { id } = await params;

  const owner: Prisma.GradeRecordWhereInput | null =
    user.role === "student" && user.studentCode
      ? { studentCode: user.studentCode }
      : user.role === "teacher"
        ? { teacherIds: { has: user.id } }
        : null;
  const file =
    owner && UUID.test(id)
      ? await prisma.gradeAssignmentFile.findFirst({
          where: { id, assignment: { gradeRecord: owner } },
          select: { key: true, name: true },
        })
      : null;
  if (!file) return new Response("ไม่พบไฟล์", { status: 404 });

  return new Response(null, {
    status: 302,
    headers: { Location: await presignDownload(file.key, file.name), "Cache-Control": "private, no-store" },
  });
}
