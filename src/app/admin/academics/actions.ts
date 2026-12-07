"use server";

import { refresh } from "next/cache";
import {
  addAcademicTeacher,
  createAcademic,
  removeAcademic,
  updateAcademic,
  type AcademicResult,
  IS_ACADEMIC,
  NOT_FOUND,
} from "@/src/lib/accounts/academics";
import { getCitizenId } from "@/src/lib/accounts/managers";

export type AcademicState = { ok: boolean; message: string };

// สิทธิ์ admin และ "แถวนี้เป็นฝ่ายวัดผลจริง" เช็คใน src/lib/accounts/academics.ts
function toState(result: AcademicResult, success: string): AcademicState {
  if (!result.ok) return { ok: false, message: result.message };
  // ให้ตารางและรายชื่อครูที่เลือกได้โหลดใหม่
  refresh();
  return { ok: true, message: success };
}

export async function addAcademicTeacherAction(teacherId: unknown): Promise<AcademicState> {
  return toState(await addAcademicTeacher(teacherId), "เพิ่มครูเป็นฝ่ายวัดผลแล้ว เข้าสู่ระบบด้วยรหัสผ่านเดียวกับตอนเป็นครู");
}

export async function createAcademicAction(input: unknown): Promise<AcademicState> {
  return toState(await createAcademic(input), "เพิ่มฝ่ายวัดผลแล้ว");
}

export async function updateAcademicAction(input: unknown): Promise<AcademicState> {
  return toState(await updateAcademic(input), "บันทึกแล้ว");
}

export async function removeAcademicAction(id: unknown): Promise<AcademicState> {
  return toState(await removeAcademic(id), "ถอดออกจากฝ่ายวัดผลแล้ว");
}

export async function getAcademicCitizenIdAction(id: unknown): Promise<AcademicState & { citizenId?: string }> {
  const result = await getCitizenId(id, IS_ACADEMIC, NOT_FOUND);
  return result.ok ? { ok: true, message: "", citizenId: result.citizenId } : { ok: false, message: result.message };
}
