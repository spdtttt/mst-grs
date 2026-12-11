import type { Status } from "@/src/lib/domain";

// ใช้ร่วมกันระหว่างหน้า dashboard และหน้าภาระงาน (records) ของนักเรียน
// หน้า dashboard ของครูใช้ป้ายสถานะ (label, badge) และสไตล์ปุ่มชุดเดียวกัน แต่ข้อความปุ่มของครูอยู่ในไฟล์ของครูเอง
// ป้ายสถานะและข้อความปุ่มของแต่ละขั้น: requested, submitted, teacher_approved เป็นปุ่มที่กดไม่ได้ (รอคนอื่นทำขั้นถัดไป)
// pending: ปุ่มยื่นคำร้อง (RequestButton), assigned: ลิงก์ไปหน้ารายละเอียดภาระงาน, completed: popup ขั้นตอน (ProcessDetail)
export const STATUS: Record<Status, { label: string; badge: string; action: string }> = {
  pending: { label: "ยังไม่ยื่นคำร้อง", badge: "bg-gray-100 text-secondary", action: "ยื่นคำร้อง" },
  requested: { label: "ยื่นคำร้องแล้ว", badge: "bg-warning-soft text-status-amber", action: "รอมอบหมายงาน" },
  assigned: { label: "มอบหมายงานแล้ว", badge: "bg-info-soft text-status-blue", action: "ดูรายละเอียด" },
  submitted: { label: "ส่งงานแล้ว", badge: "bg-info-soft text-status-blue", action: "รอคุณครูส่งผล" },
  teacher_approved: { label: "คุณครูส่งผลแล้ว", badge: "bg-warning-soft text-status-amber", action: "รอฝ่ายวัดผล" },
  completed: { label: "เสร็จสิ้น", badge: "bg-success-soft text-status-green", action: "ดูรายละเอียด" },
};

export const BUTTON: Record<"primary" | "detail" | "wait", string> = {
  primary: "bg-brand text-white hover:bg-brand-hover cursor-pointer",
  detail: "border border-brand text-brand hover:bg-brand-soft cursor-pointer",
  wait: "bg-gray-100 text-muted cursor-not-allowed",
};
export const buttonBase =
  "w-full px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand desk:w-40";

export const dateTime = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
