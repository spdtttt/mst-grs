import { after } from "next/server";
import { headers } from "next/headers";
import { prisma } from "@/src/lib/prisma";
import { getCurrentUser, type User } from "@/src/lib/auth/session";
import type { Prisma } from "@/src/generated/prisma/client";

// ชื่อการกระทำที่บันทึกใน audit_logs.action: เพิ่มชื่อใหม่ที่นี่ก่อนใช้
export type AuditAction =
  | "auth.sign_in"
  | "auth.sign_in_failed"
  | "auth.sign_out"
  | "auth.register_teacher"
  | "account.create"
  | "account.update"
  | "account.delete"
  | "account.delete_all_students"
  | "account.reset_password"
  | "account.set_password"
  | "account.add_academic"
  | "account.remove_academic"
  | "account.view_citizen_id"
  | "account.import"
  | "grade.import"
  | "grade.delete"
  | "grade.request"
  | "grade.assign"
  | "grade.receive_work"
  | "grade.submit"
  | "grade.edit"
  | "grade.approve"
  | "grade.export"
  | "setting.open_period";

type Actor = Pick<User, "id" | "role" | "fullName">;

// ข้อมูลของรายการผลการเรียนที่เก็บใน detail: รายการ completed ถูกลบตอนเก็บถาวร targetId จึงชี้ไปไม่ได้อีก
export const GRADE_AUDIT_SELECT = { studentCode: true, subjectCode: true, year: true, semester: true } as const;

// บันทึกว่าใครทำอะไร: เรียกหลังการกระทำสำเร็จแล้วเท่านั้น ใน Server Action / Route Handler
// actor: ไม่ส่ง = ผู้ใช้ที่ login อยู่ (getCurrentUser cache ไว้แล้ว ไม่ query เพิ่ม), null = ไม่ได้ login
// อ่านผู้ใช้และ IP ก่อน after: logout ลบ session ไปแล้วตอน after ทำงาน
// shortcut: after เป็น best-effort แบบเดียวกับการแจ้งเตือน ถ้า DB หลุดตอนนั้นแถวนั้นหาย (log ไว้ใน console), ถ้าต้องการรับประกันค่อยเขียนใน transaction เดียวกับการกระทำ
export async function audit(
  action: AuditAction,
  targetId: string | null = null,
  detail?: Prisma.InputJsonObject,
  actor?: Actor | null,
): Promise<void> {
  const who = actor === undefined ? await getCurrentUser() : actor;
  // IP จาก x-forwarded-for เชื่อได้เพราะ Vercel เขียนทับเอง (เหมือน attemptKey ใน sign-in.ts)
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || null;
  after(async (): Promise<void> => {
    try {
      await prisma.auditLog.create({
        data: { actorId: who?.id, actorRole: who?.role, actorName: who?.fullName, action, targetId, detail, ip },
      });
    } catch (e) {
      console.error(`[audit] บันทึก ${action} ไม่สำเร็จ`, e);
    }
  });
}
