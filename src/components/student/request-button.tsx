"use client";
import { useState } from "react";
import Swal from "sweetalert2";
import { requestGradeRecordAction } from "@/src/app/std/dashboard/actions";

// ปุ่ม "ยื่นคำร้อง": ถามยืนยันก่อน แล้วเปลี่ยนสถานะ pending -> requested (หน้าโหลดรายการใหม่เองจาก refresh() ใน action)
export function RequestButton({
  id, subject, className,
}: { id: string; subject: string; className: string }): React.JSX.Element {
  const [pending, setPending] = useState(false);

  async function request(): Promise<void> {
    const { isConfirmed } = await Swal.fire({
      icon: "question",
      title: "ยื่นคำร้องแก้ผลการเรียน?",
      text: subject,
      showCancelButton: true,
      confirmButtonText: "ยืนยันยื่นคำร้อง",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "var(--color-brand)",
      reverseButtons: true,
    });
    if (!isConfirmed) return;
    setPending(true);
    try {
      const result = await requestGradeRecordAction(id);
      await Swal.fire(
        result.ok
          ? { icon: "success", title: result.message, timer: 1500, showConfirmButton: false }
          : { icon: "error", text: result.message },
      );
    } catch {
      await Swal.fire({ icon: "error", text: "ยื่นคำร้องไม่สำเร็จ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  return (
    <button type="button" onClick={request} disabled={pending} className={`${className} disabled:cursor-wait disabled:opacity-60`}>
      {pending ? "กำลังยื่นคำร้อง..." : "ยื่นคำร้อง"}
    </button>
  );
}
