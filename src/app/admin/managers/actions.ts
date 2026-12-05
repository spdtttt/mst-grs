"use server";

import { refresh } from "next/cache";
import {
  createManager,
  deleteManager,
  setManagerPassword,
  updateManager,
  type ManagerResult,
} from "@/src/lib/accounts/managers";

export type CreateManagerState = { ok: boolean; message: string };

// เรียกจาก handleSubmit ของฟอร์มเพิ่มบัญชีผู้บริหาร: สิทธิ์ admin เช็คใน createManager
export async function createManagerAction(input: unknown): Promise<CreateManagerState> {
  const result = await createManager(input);
  if (!result.ok) return { ok: false, message: result.message };
  // ให้รายชื่อบัญชีในหน้าเดียวกันโหลดใหม่ เห็นบัญชีที่เพิ่งเพิ่มทันที
  refresh();
  return { ok: true, message: `เพิ่มบัญชี ${result.account.fullName} (${result.account.username}) แล้ว` };
}

// ปุ่มในตารางรายชื่อ: สิทธิ์ admin และ "แถวนี้เป็นบัญชีผู้บริหารจริง" เช็คใน src/lib/accounts/managers.ts
function toState(result: ManagerResult, success: string): CreateManagerState {
  if (!result.ok) return { ok: false, message: result.message };
  refresh();
  return { ok: true, message: success };
}

export async function updateManagerAction(input: unknown): Promise<CreateManagerState> {
  return toState(await updateManager(input), "บันทึกแล้ว");
}

export async function setManagerPasswordAction(input: unknown): Promise<CreateManagerState> {
  return toState(await setManagerPassword(input), "ตั้งรหัสผ่านใหม่แล้ว");
}

export async function deleteManagerAction(id: unknown): Promise<CreateManagerState> {
  return toState(await deleteManager(id), "ลบบัญชีแล้ว");
}
