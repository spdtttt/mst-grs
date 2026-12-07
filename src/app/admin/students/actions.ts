"use server";

import { refresh } from "next/cache";
import {
  createStudent,
  deleteAllStudents,
  deleteStudent,
  updateStudent,
  type StudentResult,
  NOT_FOUND,
} from "@/src/lib/accounts/students";
import { getCitizenId } from "@/src/lib/accounts/managers";

export type StudentState = { ok: boolean; message: string };

// สิทธิ์ admin และ "แถวนี้เป็นบัญชีนักเรียนจริง" เช็คใน src/lib/accounts/students.ts
function toState(result: StudentResult, success: string): StudentState {
  if (!result.ok) return { ok: false, message: result.message };
  // ให้ตารางรายชื่อในหน้าเดียวกันโหลดใหม่
  refresh();
  return { ok: true, message: success };
}

export async function createStudentAction(input: unknown): Promise<StudentState> {
  return toState(await createStudent(input), "เพิ่มนักเรียนแล้ว");
}

export async function updateStudentAction(input: unknown): Promise<StudentState> {
  return toState(await updateStudent(input), "บันทึกแล้ว");
}

export async function deleteStudentAction(id: unknown): Promise<StudentState> {
  return toState(await deleteStudent(id), "ลบบัญชีแล้ว");
}

export async function getStudentCitizenIdAction(id: unknown): Promise<StudentState & { citizenId?: string }> {
  const result = await getCitizenId(id, { role: "student" }, NOT_FOUND);
  return result.ok ? { ok: true, message: "", citizenId: result.citizenId } : { ok: false, message: result.message };
}

export async function deleteAllStudentsAction(confirm: unknown): Promise<StudentState> {
  const result = await deleteAllStudents(confirm);
  if (!result.ok) return { ok: false, message: result.message };
  refresh();
  return { ok: true, message: `ลบนักเรียน ${result.count} คนแล้ว นำเข้าไฟล์รายชื่อปีการศึกษาใหม่ได้เลย` };
}
