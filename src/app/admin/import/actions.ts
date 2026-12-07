"use server";

import { refresh } from "next/cache";
import { deleteGradeRecord } from "@/src/lib/grade-records";

export type GradeRecordState = { ok: boolean; message: string };

// สิทธิ์ admin เช็คใน deleteGradeRecord
export async function deleteGradeRecordAction(id: unknown): Promise<GradeRecordState> {
  const result = await deleteGradeRecord(id);
  if (!result.ok) return { ok: false, message: result.message };
  // ให้ตารางในหน้าเดียวกันโหลดใหม่
  refresh();
  return { ok: true, message: "ลบรายการแล้ว" };
}
