"use client";
import { useId, useRef } from "react";
import { MdClose } from "react-icons/md";

// at: วันเวลาที่ server จัดรูปแบบมาแล้ว (null = ยังไม่ถึงขั้นนั้น)
export type ProcessStep = { label: string; at: string | null };

// เปิด/ปิด popup ด้วย CSS ล้วน: starting: (@starting-style) คือหน้าตาตอนเริ่มเปิด, ไม่มี open คือหน้าตาตอนปิด
// transition-discrete ให้ display/overlay รอ animation ปิดจบก่อนค่อยซ่อน (เบราว์เซอร์เก่าแค่ไม่มี animation)
// ใช้ร่วมกับ popup ส่งผลของครู (teacher/record-actions.tsx)
export const DIALOG_MOTION =
  "translate-y-3 scale-95 opacity-0 transition-all transition-discrete duration-300 ease-out " +
  "open:translate-y-0 open:scale-100 open:opacity-100 " +
  "starting:open:translate-y-3 starting:open:scale-95 starting:open:opacity-0 " +
  "backdrop:bg-black/0 backdrop:backdrop-blur-none backdrop:transition-all backdrop:transition-discrete backdrop:duration-300 " +
  "open:backdrop:bg-black/40 open:backdrop:backdrop-blur-[2px] " +
  "starting:open:backdrop:bg-black/0 starting:open:backdrop:backdrop-blur-none " +
  "motion-reduce:transition-none motion-reduce:backdrop:transition-none";

// ขั้นตอนค่อยๆ โผล่ทีละขั้นตอนเปิด: delay เป็น class คงที่เพราะห้ามใช้ inline style
const STEP_DELAY = ["delay-100", "delay-150", "delay-200", "delay-250", "delay-300", "delay-350"];

// ปุ่ม "ดูรายละเอียด" + popup วันเวลาของแต่ละขั้น: ใช้ <dialog> ของเบราว์เซอร์ (Esc ปิดได้ โฟกัสอยู่ใน popup ให้เอง)
// student: บรรทัดชื่อนักเรียนใต้ชื่อวิชา (หน้าของฝ่ายวัดผล) หน้านักเรียนไม่ต้องส่ง
// ariaLabel: ชื่อปุ่มสำหรับโปรแกรมอ่านหน้าจอ เมื่อปุ่มหลายแถวมีข้อความเหมือนกัน (ไม่ส่ง = ใช้ label)
export function ProcessDetail({
  className, label, ariaLabel, title, student, grade, steps,
}: {
  className: string; label: string; ariaLabel?: string; title: string; student?: string; grade: string; steps: ProcessStep[];
}): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} aria-label={ariaLabel} className={className}>
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        // กดพื้นหลังนอกกล่องเพื่อปิด: คลิกที่ backdrop นับเป็นคลิกที่ตัว <dialog> เอง
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        // text-left/text-base/whitespace-normal: <dialog> รับสไตล์ตัวอักษรจากที่วางปุ่ม (เช่น ช่องตาราง text-right) ตั้งค่าของตัวเองไว้
        className={`text-ink m-auto w-[calc(100%-2rem)] max-w-md bg-white p-0 text-left text-base font-normal whitespace-normal ${DIALOG_MOTION}`}
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-muted text-xs">รายละเอียดการแก้ไขผลการเรียน</p>
              <h3 id={titleId} className="text-ink mt-1 font-medium">
                {title}
              </h3>
              {student && <p className="text-secondary mt-1 text-sm">{student}</p>}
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
              <li
                key={step.label}
                className={`relative flex gap-3 pb-5 transition duration-300 ease-out last:pb-0 starting:translate-x-2 starting:opacity-0 motion-reduce:transition-none ${STEP_DELAY[i] ?? "delay-350"}`}
              >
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
