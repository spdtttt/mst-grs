"use server";

import { prepareUploads, saveAssignment, type UploadTicket } from "@/src/lib/grade-assignments";

// สิทธิ์ (ครูผู้สอนของรายการ), ช่วงเปิดระบบ และสถานะเช็คใน prepareUploads/saveAssignment
export async function prepareUploadsAction(
  recordId: unknown,
  files: unknown,
  from: unknown,
): Promise<{ ok: true; tickets: UploadTicket[] } | { ok: false; message: string }> {
  const result = await prepareUploads(recordId, files, from);
  return result.ok ? result : { ok: false, message: result.message };
}

export async function saveAssignmentAction(recordId: unknown, input: unknown): Promise<{ ok: boolean; message: string }> {
  const result = await saveAssignment(recordId, input);
  return result.ok ? { ok: true, message: "มอบหมายงานแล้ว" } : { ok: false, message: result.message };
}
