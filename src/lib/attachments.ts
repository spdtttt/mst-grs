// กติกาไฟล์แนบของงาน: ใช้ทั้งฝั่ง server (src/lib/r2.ts, grade-assignments.ts) และฟอร์มของครูในเบราว์เซอร์ (ไม่มีค่าลับ)

export const MAX_FILE_SIZE = 10 * 1024 * 1024; // ตรงกับ CHECK ของ grade_assignment_files.size
export const MAX_FILES = 10;

// ชนิดไฟล์ที่รับ ตัดสินจากนามสกุล: type ที่เบราว์เซอร์ส่งมาเชื่อไม่ได้ (บางไฟล์เป็นค่าว่าง)
const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  zip: "application/zip",
};
// ใช้กับ <input type="file" accept>
export const FILE_ACCEPT = Object.keys(FILE_TYPES).map((e) => `.${e}`).join(",");

export function fileType(name: string): string | null {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  // hasOwn: นามสกุลอย่าง .constructor หรือ .__proto__ ไม่ให้ไปเจอ property ของ Object.prototype
  return Object.hasOwn(FILE_TYPES, ext) ? FILE_TYPES[ext] : null;
}

export function fileSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
