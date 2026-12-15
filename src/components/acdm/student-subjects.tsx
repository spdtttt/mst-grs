"use client";
import { useId, useRef } from "react";
import { MdClose } from "react-icons/md";
import type { StudentSubject } from "@/src/lib/student-progress";
import { DIALOG_MOTION } from "@/src/components/student/process-detail";
import { STATUS } from "@/src/components/student/status";

function SubjectList({ title, subjects }: { title: string; subjects: StudentSubject[] }): React.JSX.Element {
  return (
    <section className="mt-5">
      <h4 className="text-ink text-sm font-medium">
        {title} <span className="text-muted font-normal">({subjects.length} วิชา)</span>
      </h4>
      {subjects.length === 0 ? (
        <p className="text-muted mt-2 text-sm">-</p>
      ) : (
        <ul className="divide-line mt-2 divide-y">
          {subjects.map((s) => (
            <li key={s.id} className="flex items-start justify-between gap-3 py-2 text-sm">
              <div>
                <p className="text-ink">
                  <span className="text-secondary font-mono">{s.subjectCode}</span> {s.subjectName}
                </p>
                <p className="text-muted text-xs">
                  ภาคเรียน {s.semester}/{s.year} · ผลการเรียน{" "}
                  <span className="text-red-600">{s.originalGrade}</span>
                  {s.newGrade && <> → <span className="text-ink font-medium">{s.newGrade}</span></>}
                </p>
              </div>
              <span className={`shrink-0 px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS[s.process].badge}`}>
                {STATUS[s.process].label}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ปุ่ม "ดูรายละเอียด" + popup วิชาที่ผ่านแล้ว (completed) และยังไม่ผ่าน ของนักเรียนหนึ่งคน
// subjects มากับแถวจาก server แล้ว: เปิด popup ไม่ต้องโหลดเพิ่ม
export function StudentSubjects({
  student, subjects, className,
}: { student: string; subjects: StudentSubject[]; className: string }): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const passed = subjects.filter((s) => s.process === "completed");
  const pending = subjects.filter((s) => s.process !== "completed");

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        aria-label={`ดูรายละเอียด ${student}`}
        className={className}
      >
        ดูรายละเอียด
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        // กดพื้นหลังนอกกล่องเพื่อปิด: คลิกที่ backdrop นับเป็นคลิกที่ตัว <dialog> เอง
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        // text-left/text-base/whitespace-normal: ปุ่มอยู่ในช่องตาราง text-right ไม่ให้ popup รับสไตล์ตัวอักษรนั้นมา
        className={`text-ink m-auto w-[calc(100%-2rem)] max-w-lg bg-white p-0 text-left text-base font-normal whitespace-normal overscroll-contain ${DIALOG_MOTION}`}
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-muted text-xs">รายละเอียดผลการเรียน</p>
              <h3 id={titleId} className="text-ink mt-1 font-medium">
                {student}
              </h3>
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
          {/* เลื่อนเฉพาะรายชื่อวิชา: หัวและปุ่มปิดอยู่กับที่, overscroll-contain ไม่ให้เลื่อนทะลุไปหน้าข้างหลัง */}
          {/* สูงไม่เกินจอลบส่วนหัว (จอเตี้ยแนวนอนไม่เกิดเลื่อนซ้อนสองชั้น), tabIndex: กดลูกศรเลื่อนด้วยคีย์บอร์ดได้ (โฟกัสแรกอยู่ที่ปุ่มปิด) */}
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={titleId}
            className="max-h-[calc(100dvh-12rem)] overflow-y-auto overscroll-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <SubjectList title="ยังไม่ผ่าน" subjects={pending} />
            <SubjectList title="ผ่านแล้ว" subjects={passed} />
          </div>
        </div>
      </dialog>
    </>
  );
}
