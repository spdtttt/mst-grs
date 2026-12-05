"use server";

import { createManager } from "@/src/lib/accounts/create-manager";

export type CreateManagerState = { ok: boolean; message: string };

// เรียกจาก handleSubmit ของฟอร์มเพิ่มบัญชีผู้บริหาร: สิทธิ์ admin เช็คใน createManager
export async function createManagerAction(input: unknown): Promise<CreateManagerState> {
  const result = await createManager(input);
  if (!result.ok) return { ok: false, message: result.message };
  return { ok: true, message: `เพิ่มบัญชี ${result.account.fullName} (${result.account.username}) แล้ว` };
}
