"use client";
import { useState } from "react";
import Swal from "sweetalert2";
import { deleteGradeRecordAction } from "@/src/app/admin/import/actions";
import { ChoiceSelect, type Option } from "@/src/components/admin/prefix-select";
import { Pagination, SearchInput, useUrlFilter } from "@/src/components/admin/url-filters";
import type { Status } from "@/src/lib/domain";

export type GradeRecordRowData = {
  id: string;
  subjectCode: string;
  subjectName: string;
  credit: string;
  classroom: string;
  teachers: string[];
  studentCode: string;
  studentName: string;
  rollNumber: number;
  year: string;
  semester: string;
  originalGrade: string;
  process: Status;
};

// ความคืบหน้าของแต่ละขั้น: ความกว้างเป็น class คงที่ เพราะห้ามใช้ inline style
const PROCESS: Record<Status, { label: string; percent: number; bar: string }> = {
  pending: { label: "รอดำเนินการ", percent: 0, bar: "w-0" },
  requested: { label: "ยื่นคำร้องแล้ว", percent: 25, bar: "w-1/4" },
  assigned: { label: "มอบหมายครูแล้ว", percent: 50, bar: "w-1/2" },
  submitted: { label: "ส่งงานแล้ว", percent: 50, bar: "w-1/2" },
  teacher_approved: { label: "ครูอนุมัติแล้ว", percent: 75, bar: "w-3/4" },
  completed: { label: "เสร็จสิ้น", percent: 100, bar: "w-full" },
};
const PROCESS_OPTIONS: Option[] = Object.entries(PROCESS).map(([value, p]) => ({ value, label: p.label }));

const cellClass = "px-4 py-3";

function ProgressBar({ process }: { process: Status }): React.JSX.Element {
  const p = PROCESS[process];
  return (
    <div className="min-w-32">
      <div
        role="progressbar"
        aria-label={p.label}
        aria-valuenow={p.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full bg-gray-200"
      >
        <div className={`bg-sidebar-active h-full ${p.bar}`} />
      </div>
      <p className="text-secondary mt-1 text-xs">
        {p.label} {p.percent}%
      </p>
    </div>
  );
}

function GradeRecordRow({ record }: { record: GradeRecordRowData }): React.JSX.Element {
  const [pending, setPending] = useState(false);

  async function remove(): Promise<void> {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title: "ลบรายการนี้?",
      text: `${record.subjectCode} ${record.subjectName} ของ ${record.studentName} (${record.studentCode}) กู้คืนไม่ได้`,
      showCancelButton: true,
      confirmButtonText: "ลบรายการ",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "var(--color-red-600)",
      reverseButtons: true,
      focusCancel: true,
    });
    if (!isConfirmed) return;
    setPending(true);
    try {
      const result = await deleteGradeRecordAction(record.id);
      if (!result.ok) await Swal.fire({ icon: "error", text: result.message });
    } catch {
      await Swal.fire({ icon: "error", text: "ลบไม่สำเร็จ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  return (
    <tr className="align-top">
      <td className={cellClass}>
        <p className="font-mono">{record.subjectCode}</p>
        <p className="text-secondary text-xs">
          {record.subjectName} ({record.credit} หน่วยกิต)
        </p>
      </td>
      <td className={cellClass}>
        <p>{record.studentName}</p>
        <p className="text-secondary text-xs">
          <span className="font-mono">{record.studentCode}</span> ม.{record.classroom} เลขที่ {record.rollNumber}
        </p>
      </td>
      <td className={`${cellClass} text-xs`}>
        {record.teachers.map((t) => (
          <p key={t}>{t}</p>
        ))}
      </td>
      <td className={`${cellClass} whitespace-nowrap`}>
        {record.semester}/{record.year}
      </td>
      <td className={`${cellClass} font-medium text-red-600`}>{record.originalGrade}</td>
      <td className={cellClass}>
        <ProgressBar process={record.process} />
      </td>
      <td className={`${cellClass} text-right`}>
        <button
          type="button"
          onClick={remove}
          disabled={pending}
          className="cursor-pointer px-3 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-wait disabled:opacity-60"
        >
          {pending ? "กำลังลบ..." : "ลบ"}
        </button>
      </td>
    </tr>
  );
}

// records คือแถวของหน้านี้ที่ server กรองและแบ่งหน้ามาแล้ว (ตัวกรองอยู่ใน query string)
// terms: ภาคเรียน/ปีการศึกษาที่มีในระบบ เช่น "2/2568" เรียงปีใหม่ก่อน
export function GradeRecordTable({
  records, terms, page, pages, total,
}: { records: GradeRecordRowData[]; terms: string[]; page: number; pages: number; total: number }): React.JSX.Element {
  const { get, set } = useUrlFilter();
  const termOptions = terms.map((t) => ({ value: t, label: `ภาคเรียนที่ ${t}` }));

  return (
    <>
      <div className="grid gap-3 px-6 pb-4 sm:grid-cols-[12rem_12rem_1fr]">
        <ChoiceSelect
          id="grade-filter-term"
          clearable
          placeholder="ทุกภาคเรียน"
          options={termOptions}
          value={get("term")}
          onChange={(v) => set("term", v)}
        />
        <ChoiceSelect
          id="grade-filter-process"
          clearable
          placeholder="ทุกสถานะ"
          options={PROCESS_OPTIONS}
          value={get("process")}
          onChange={(v) => set("process", v)}
        />
        <SearchInput label="ค้นหาวิชา นักเรียน หรือครูผู้สอน" />
      </div>

      {records.length === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ไม่พบรายการที่ตรงกับตัวกรอง</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-line text-secondary border-b">
              <tr>
                <th scope="col" className={`${cellClass} font-medium`}>วิชา</th>
                <th scope="col" className={`${cellClass} font-medium`}>นักเรียน</th>
                <th scope="col" className={`${cellClass} font-medium`}>ครูผู้สอน</th>
                <th scope="col" className={`${cellClass} font-medium`}>ภาคเรียน</th>
                <th scope="col" className={`${cellClass} font-medium`}>ผล</th>
                <th scope="col" className={`${cellClass} font-medium`}>ความคืบหน้า</th>
                <th scope="col" className={`${cellClass} text-right font-medium`}>จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-line text-ink divide-y">
              {records.map((r) => (
                <GradeRecordRow key={r.id} record={r} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {total > 0 && <Pagination page={page} pages={pages} total={total} unit="รายการ" />}
    </>
  );
}
