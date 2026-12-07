"use server";

import { refresh } from "next/cache";
import {
  createTeacher,
  deleteTeacher,
  resetTeacherPassword,
  updateTeacher,
  type TeacherResult,
  NOT_FOUND,
} from "@/src/lib/accounts/teachers";
import { getCitizenId } from "@/src/lib/accounts/managers";

export type TeacherState = { ok: boolean; message: string };

// สิทธิ์ admin และ "แถวนี้เป็นบัญชีครูจริง" เช็คใน src/lib/accounts/teachers.ts
function toState(result: TeacherResult, success: string): TeacherState {
  if (!result.ok) return { ok: false, message: result.message };
  // ให้ตารางรายชื่อในหน้าเดียวกันโหลดใหม่
  refresh();
  return { ok: true, message: success };
}

export async function createTeacherAction(input: unknown): Promise<TeacherState> {
  return toState(await createTeacher(input), "เพิ่มครูแล้ว ให้ครูตั้งรหัสผ่านที่หน้าลงทะเบียน");
}

export async function updateTeacherAction(input: unknown): Promise<TeacherState> {
  return toState(await updateTeacher(input), "บันทึกแล้ว");
}

export async function resetTeacherPasswordAction(id: unknown): Promise<TeacherState> {
  return toState(await resetTeacherPassword(id), "รีเซ็ตรหัสผ่านแล้ว ให้ครูตั้งรหัสผ่านใหม่ที่หน้าลงทะเบียน");
}

export async function deleteTeacherAction(id: unknown): Promise<TeacherState> {
  return toState(await deleteTeacher(id), "ลบบัญชีแล้ว");
}

export async function getTeacherCitizenIdAction(id: unknown): Promise<TeacherState & { citizenId?: string }> {
  const result = await getCitizenId(id, { role: "teacher" }, NOT_FOUND);
  return result.ok ? { ok: true, message: "", citizenId: result.citizenId } : { ok: false, message: result.message };
}
