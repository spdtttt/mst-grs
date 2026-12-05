"use server";

import { registerTeacher } from "@/src/lib/auth/teacher-register";

export type RegisterState = { ok: boolean; message: string };

// เรียกจาก handleSubmit ของฟอร์มลงทะเบียนครู: ค่าทุกช่องอยู่ใน state ของฟอร์มอยู่แล้ว (รวม react-select)
export async function registerTeacherAction(input: unknown): Promise<RegisterState> {
  const { status, message } = await registerTeacher(input);
  return { ok: status === 200, message };
}
