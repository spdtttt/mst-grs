import type { Role } from "./domain";

export type User = { id: string; role: Role; fullName: string };

// shortcut: ยังไม่มีระบบ auth (ถอด backend เดิมออกแล้ว) คืน null เสมอ, เปลี่ยนเป็น Supabase Auth ตอนเชื่อมต่อ
export async function getCurrentUser(): Promise<User | null> {
  return null;
}
