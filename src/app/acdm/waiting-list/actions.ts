"use server";

import { refresh } from "next/cache";
import { approveGradeRecord } from "@/src/lib/grade-records";

export type ApproveState = { ok: boolean; message: string };

// สิทธิ์ (ฝ่ายวัดผล), ช่วงเปิดระบบ และสถานะเช็คใน grade-records.ts
// โหลดรายการใหม่ทั้งตอนสำเร็จและไม่สำเร็จ: ไม่สำเร็จส่วนใหญ่เพราะมีคนอนุมัติไปแล้ว แถวนั้นจะได้หายไปเอง
export async function approveGradeRecordAction(id: unknown): Promise<ApproveState> {
  const result = await approveGradeRecord(id);
  refresh();
  return result.ok ? { ok: true, message: "อนุมัติแล้ว" } : { ok: false, message: result.message };
}
