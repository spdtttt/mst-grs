"use server";

import { refresh } from "next/cache";
import { confirmWorkReceived, editNewGrade, submitNewGrade } from "@/src/lib/grade-records";

export type TeacherActionState = { ok: boolean; message: string };

// สิทธิ์ (ครูผู้สอนของรายการ), ช่วงเปิดระบบ และสถานะเช็คใน grade-records.ts
// ให้รายการในหน้าเดียวกันโหลดใหม่ (สถานะและปุ่มเปลี่ยนตาม) ทั้งตอนสำเร็จและไม่สำเร็จ:
// ไม่สำเร็จส่วนใหญ่เพราะสถานะเปลี่ยนไปแล้ว (409) ครูจะได้เห็นสถานะจริงโดยไม่ต้องโหลดหน้าเอง
export async function confirmWorkReceivedAction(id: unknown): Promise<TeacherActionState> {
  const result = await confirmWorkReceived(id);
  refresh();
  return result.ok ? { ok: true, message: "ยืนยันรับงานแล้ว" } : { ok: false, message: result.message };
}

export async function submitNewGradeAction(id: unknown, grade: unknown): Promise<TeacherActionState> {
  const result = await submitNewGrade(id, grade);
  refresh();
  return result.ok ? { ok: true, message: "ส่งผลการเรียนแล้ว" } : { ok: false, message: result.message };
}

export async function editNewGradeAction(id: unknown, grade: unknown): Promise<TeacherActionState> {
  const result = await editNewGrade(id, grade);
  refresh();
  return result.ok ? { ok: true, message: "แก้ไขผลการเรียนแล้ว" } : { ok: false, message: result.message };
}
