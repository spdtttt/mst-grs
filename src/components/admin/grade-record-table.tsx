"use client";
import { useState } from "react";
import Swal from "sweetalert2";
import { deleteGradeRecordAction } from "@/src/app/admin/import/actions";
import { ChoiceSelect, inputField, type Option } from "@/src/components/admin/prefix-select";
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

// shortcut: แสดงสูงสุด 200 แถวถ้าไม่ได้กรอง, ถ้าต้องดูทั้งหมดในหน้าเดียวค่อยทำแบ่งหน้า
const MAX_ROWS = 200;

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

export function GradeRecordTable({ records }: { records: GradeRecordRowData[] }): React.JSX.Element {
  const [term, setTerm] = useState("");
  const [process, setProcess] = useState("");
  const [query, setQuery] = useState("");

  // ภาคเรียน/ปีการศึกษาที่มีในข้อมูล เช่น "2/2568" (records เรียงปีใหม่ก่อนมาจาก server แล้ว)
  const termOptions = [...new Set(records.map((r) => `${r.semester}/${r.year}`))].map((t) => ({
    value: t,
    label: `ภาคเรียนที่ ${t}`,
  }));

  const q = query.trim().toLowerCase();
  const filtered = records.filter(
    (r) =>
      (!term || `${r.semester}/${r.year}` === term) &&
      (!process || r.process === process) &&
      (!q ||
        [r.subjectCode, r.subjectName, r.studentCode, r.studentName, ...r.teachers].some((v) =>
          v.toLowerCase().includes(q),
        )),
  );
  const shown = filtered.slice(0, MAX_ROWS);

  return (
    <>
      <div className="grid gap-3 px-6 pb-4 sm:grid-cols-[12rem_12rem_1fr]">
        <ChoiceSelect
          id="grade-filter-term"
          clearable
          placeholder="ทุกภาคเรียน"
          options={termOptions}
          value={term}
          onChange={setTerm}
        />
        <ChoiceSelect
          id="grade-filter-process"
          clearable
          placeholder="ทุกสถานะ"
          options={PROCESS_OPTIONS}
          value={process}
          onChange={setProcess}
        />
        <input
          type="search"
          aria-label="ค้นหาวิชา นักเรียน หรือครูผู้สอน"
          placeholder="ค้นหาวิชา นักเรียน หรือครูผู้สอน"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={inputField}
        />
      </div>

      {filtered.length === 0 ? (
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
              {shown.map((r) => (
                <GradeRecordRow key={r.id} record={r} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > MAX_ROWS && (
        <p className="text-muted px-6 py-4 text-sm">
          แสดง {MAX_ROWS} จาก {filtered.length} รายการ เลือกตัวกรองหรือค้นหาเพื่อดูรายการอื่น
        </p>
      )}
    </>
  );
}
