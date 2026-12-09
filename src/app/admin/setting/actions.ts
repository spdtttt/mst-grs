"use server";

import { refresh } from "next/cache";
import { saveOpenPeriod } from "@/src/lib/open-period";

export type OpenPeriodState = { ok: boolean; message: string };

// เรียกจากฟอร์มตั้งช่วงวันที่เปิดระบบ: สิทธิ์ admin เช็คใน saveOpenPeriod
export async function saveOpenPeriodAction(input: unknown): Promise<OpenPeriodState> {
  const result = await saveOpenPeriod(input);
  if (!result.ok) return { ok: false, message: result.message };
  // ให้สถานะในหน้าเดียวกันโหลดใหม่
  refresh();
  return { ok: true, message: "บันทึกแล้ว" };
}
