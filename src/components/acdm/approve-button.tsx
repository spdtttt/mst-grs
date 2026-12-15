"use client";
import { useState } from "react";
import Swal from "sweetalert2";
import { approveGradeRecordAction } from "@/src/app/acdm/waiting-list/actions";

// ปุ่ม "อนุมัติ": ถามยืนยันก่อน แล้วเปลี่ยนสถานะ teacher_approved -> completed (หน้าโหลดรายการใหม่เองจาก refresh() ใน action)
// grade: ผลการเรียนใหม่ที่แสดงอยู่บนหน้า ส่งไปให้ server อนุมัติเฉพาะผลนี้
export function ApproveButton({ id, grade, subject, className }: { id: string; grade: string; subject: string; className: string }): React.JSX.Element {
  const [pending, setPending] = useState(false);

  async function approve(): Promise<void> {
    const { isConfirmed } = await Swal.fire({
      icon: "question",
      title: "ยืนยันอนุมัติผลการเรียน?",
      text: subject,
      showCancelButton: true,
      confirmButtonText: "อนุมัติ",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "var(--color-brand)",
      reverseButtons: true,
    });
    if (!isConfirmed) return;
    setPending(true);
    try {
      const result = await approveGradeRecordAction(id, grade);
      await Swal.fire(
        result.ok
          ? { icon: "success", title: result.message, timer: 1500, showConfirmButton: false }
          : { icon: "error", text: result.message },
      );
    } catch {
      await Swal.fire({ icon: "error", text: "อนุมัติไม่สำเร็จ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={approve}
      disabled={pending}
      aria-label={`อนุมัติ ${subject}`}
      className={`${className} disabled:cursor-wait disabled:opacity-60`}
    >
      {pending ? "กำลังบันทึก..." : "อนุมัติ"}
    </button>
  );
}
