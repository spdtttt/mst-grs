"use server";

import { refresh } from "next/cache";
import { requestGradeRecord } from "@/src/lib/grade-records";

export type RequestState = { ok: boolean; message: string };

// สิทธิ์ (นักเรียนเจ้าของรายการ) และช่วงเปิดระบบเช็คใน requestGradeRecord
export async function requestGradeRecordAction(id: unknown): Promise<RequestState> {
  const result = await requestGradeRecord(id);
  if (!result.ok) return { ok: false, message: result.message };
  // ให้รายการในหน้าเดียวกันโหลดใหม่ (สถานะและปุ่มเปลี่ยนตาม)
  refresh();
  return { ok: true, message: "ยื่นคำร้องแล้ว" };
}
