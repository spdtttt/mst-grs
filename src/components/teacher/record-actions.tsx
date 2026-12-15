"use client";
import { useId, useRef, useState } from "react";
import Swal from "sweetalert2";
import { MdClose } from "react-icons/md";
import {
  confirmWorkReceivedAction,
  editNewGradeAction,
  submitNewGradeAction,
} from "@/src/app/teacher/dashboard/actions";
import { ChoiceSelect, labelClass } from "@/src/components/admin/prefix-select";
import { DIALOG_MOTION } from "@/src/components/student/process-detail";
import { BUTTON, buttonBase } from "@/src/components/student/status";
import { NEW_GRADES } from "@/src/lib/domain";

const gradeOptions = NEW_GRADES.map((g) => ({ value: g, label: g }));

// ปุ่ม "ยืนยันรับงาน": ถามยืนยันก่อน แล้วเปลี่ยนสถานะ assigned -> submitted (หน้าโหลดรายการใหม่เองจาก refresh() ใน action)
export function ReceiveButton({
  id,
  subject,
  className,
}: {
  id: string;
  subject: string;
  className: string;
}): React.JSX.Element {
  const [pending, setPending] = useState(false);

  async function receive(): Promise<void> {
    const { isConfirmed } = await Swal.fire({
      icon: "question",
      title: "ยืนยันรับงาน?",
      text: subject,
      showCancelButton: true,
      confirmButtonText: "ยืนยันรับงาน",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "var(--color-brand)",
      reverseButtons: true,
    });
    if (!isConfirmed) return;
    setPending(true);
    try {
      const result = await confirmWorkReceivedAction(id);
      await Swal.fire(
        result.ok
          ? {
              icon: "success",
              title: result.message,
              timer: 1500,
              showConfirmButton: false,
            }
          : { icon: "error", text: result.message },
      );
    } catch {
      await Swal.fire({ icon: "error", text: "ยืนยันรับงานไม่สำเร็จ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={receive}
      disabled={pending}
      aria-label={`ยืนยันรับงาน ${subject}`}
      className={`${className} disabled:cursor-wait disabled:opacity-60`}
    >
      {pending ? "กำลังบันทึก..." : "ยืนยันรับงาน"}
    </button>
  );
}

// ปุ่ม "ส่งผล" + popup เลือกผลการเรียนใหม่: submitted -> teacher_approved
// Swal อยู่ใต้ <dialog> (top layer): ยังไม่เลือกผลแจ้งในกล่อง, ผลจาก server ปิด popup ก่อนแล้วค่อยแจ้งด้วย Swal
// (ไม่สำเร็จ action โหลดรายการใหม่ ถ้าสถานะเปลี่ยนแล้ว popup นี้หายไปพร้อมแถว ข้อความในกล่องจะไม่มีใครเห็น)
// currentGrade: ส่งมา = โหมด "แก้ไขผล" ของรายการ teacher_approved (ยังไม่อนุมัติ) เปิด popup พร้อมผลเดิมที่ส่งไว้ สถานะไม่เปลี่ยน
export function SubmitGradeButton({
  id,
  subject,
  student,
  originalGrade,
  currentGrade,
  className,
}: {
  id: string;
  subject: string;
  student: string;
  originalGrade: string;
  currentGrade?: string;
  className: string;
}): React.JSX.Element {
  const edit = currentGrade !== undefined;
  const label = edit ? "แก้ไขผล" : "ส่งผล";
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const selectId = useId();
  const [grade, setGrade] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  // สร้าง react-select เมื่อเปิดครั้งแรก: แถว submitted หลายแถวไม่ต้องสร้างทุกแถวตั้งแต่โหลดหน้า
  const [opened, setOpened] = useState(false);

  function open(): void {
    setGrade(currentGrade ?? "");
    setError("");
    setOpened(true);
    dialog.current?.showModal();
  }

  async function submit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (!grade) return setError("กรุณาเลือกผลการเรียนใหม่");
    // เลือกผลเดิม: ไม่ต้องส่งไป server
    if (grade === currentGrade) return dialog.current?.close();
    setPending(true);
    setError("");
    try {
      const result = await (edit ? editNewGradeAction : submitNewGradeAction)(id, grade);
      dialog.current?.close();
      await Swal.fire(
        result.ok
          ? {
              icon: "success",
              title: result.message,
              timer: 1500,
              showConfirmButton: false,
            }
          : { icon: "error", text: result.message },
      );
    } catch {
      dialog.current?.close();
      await Swal.fire({ icon: "error", text: `${label}ไม่สำเร็จ กรุณาลองใหม่` });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label={`${label} ${subject} ${student}`}
        className={className}
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        // กดพื้นหลังนอกกล่องเพื่อปิด (ระหว่างบันทึกปิดไม่ได้): คลิกที่ backdrop นับเป็นคลิกที่ตัว <dialog> เอง
        onClick={(e) =>
          e.target === e.currentTarget && !pending && dialog.current?.close()
        }
        onCancel={(e) => pending && e.preventDefault()}
        // overflow-visible: เมนูของ react-select ยื่นพ้นกล่องได้ ไม่ถูกตัดหรือเกิด scrollbar
        className={`m-auto w-[calc(100%-2rem)] max-w-md overflow-visible bg-white p-0 ${DIALOG_MOTION}`}
      >
        <form onSubmit={submit} className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-muted text-xs">{edit ? "แก้ไขผลการเรียน" : "ส่งผลการเรียน"}</p>
              <h3 id={titleId} className="text-ink mt-1 font-medium">
                {subject}
              </h3>
              <p className="text-secondary mt-1 text-sm">{student}</p>
            </div>
            <button
              type="button"
              aria-label="ปิด"
              disabled={pending}
              onClick={() => dialog.current?.close()}
              className="text-secondary cursor-pointer p-1 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed"
            >
              <MdClose className="size-5" />
            </button>
          </div>
          <p className="text-secondary mt-5 text-sm">
            ผลการเรียนเดิม{" "}
            <span className="font-medium text-red-600">{originalGrade}</span>
          </p>
          <label htmlFor={selectId} className={`${labelClass} mt-4`}>
            ผลการเรียนใหม่
          </label>
          {opened && (
            // react-select กลืน Esc ทุกครั้ง (preventDefault) popup เลยไม่ปิด: เมนูปิดอยู่ให้ Esc ปิด popup เอง
            <div
              onKeyDownCapture={(e) => {
                const menuOpen =
                  (e.target as HTMLElement).getAttribute("aria-expanded") ===
                  "true";
                if (e.key === "Escape" && !menuOpen && !pending)
                  dialog.current?.close();
              }}
            >
              <ChoiceSelect
                id={selectId}
                value={grade}
                onChange={setGrade}
                options={gradeOptions}
                placeholder="เลือกผลการเรียน"
                disabled={pending}
                maxMenuHeight={216}
              />
            </div>
          )}
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-col-reverse gap-2 desk:flex-row desk:justify-end">
            <button
              type="button"
              disabled={pending}
              onClick={() => dialog.current?.close()}
              className={`${buttonBase} ${BUTTON.detail} disabled:cursor-not-allowed disabled:opacity-60`}
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={pending}
              aria-busy={pending}
              className={`${buttonBase} ${BUTTON.primary} disabled:cursor-wait disabled:opacity-60`}
            >
              {pending ? "กำลังบันทึก..." : edit ? "บันทึก" : "ส่งผล"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
