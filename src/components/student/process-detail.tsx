"use client";
import { useId, useRef } from "react";
import { MdClose } from "react-icons/md";

// at: วันเวลาที่ server จัดรูปแบบมาแล้ว (null = ยังไม่ถึงขั้นนั้น)
export type ProcessStep = { label: string; at: string | null };

// ปุ่ม "ดูรายละเอียด" + popup วันเวลาของแต่ละขั้น: ใช้ <dialog> ของเบราว์เซอร์ (Esc ปิดได้ โฟกัสอยู่ใน popup ให้เอง)
export function ProcessDetail({
  className, label, title, grade, steps,
}: { className: string; label: string; title: string; grade: string; steps: ProcessStep[] }): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={className}>
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        // กดพื้นหลังนอกกล่องเพื่อปิด: คลิกที่ backdrop นับเป็นคลิกที่ตัว <dialog> เอง
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="m-auto w-[calc(100%-2rem)] max-w-md bg-white p-0 backdrop:bg-black/40"
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-muted text-xs">รายละเอียดการแก้ไขผลการเรียน</p>
              <h3 id={titleId} className="text-ink mt-1 font-medium">
                {title}
              </h3>
              <p className="text-secondary mt-1 text-sm">ผลการเรียน {grade}</p>
            </div>
            <button
              type="button"
              aria-label="ปิด"
              onClick={() => dialog.current?.close()}
              className="text-secondary cursor-pointer p-1 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <MdClose className="size-5" />
            </button>
          </div>
          <ol className="mt-6">
            {steps.map((step, i) => (
              <li key={step.label} className="relative flex gap-3 pb-5 last:pb-0">
                {i < steps.length - 1 && <span className="bg-line absolute top-4 left-[5px] h-full w-0.5" />}
                <span
                  className={`relative mt-1.5 size-3 shrink-0 rounded-full ${step.at ? "bg-sidebar-active" : "bg-gray-300"}`}
                />
                <div>
                  <p className="text-ink text-sm">{step.label}</p>
                  <p className="text-muted text-xs">{step.at ?? "-"}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </dialog>
    </>
  );
}
