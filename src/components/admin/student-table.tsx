"use client";
import { useState, type SubmitEvent } from "react";
import Swal from "sweetalert2";
import {
  deleteAllStudentsAction,
  deleteStudentAction,
  getStudentCitizenIdAction,
  updateStudentAction,
  type StudentState,
} from "@/src/app/admin/students/actions";
import { ChoiceSelect, inputField } from "@/src/components/admin/prefix-select";
import {
  EMPTY_STUDENT,
  GRADE_OPTIONS,
  ROOM_OPTIONS,
  StudentFields,
  type StudentValues,
} from "@/src/components/admin/student-form";
import { CLEAR_STUDENTS_CONFIRM } from "@/src/lib/domain";

export type StudentRowData = {
  id: string;
  namePrefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  studentCode: string | null;
  classroom: string | null;
  rollNumber: number | null;
};

// shortcut: แสดงสูงสุด 200 แถวถ้าไม่ได้กรอง, ถ้าต้องดูทั้งหมดในหน้าเดียวค่อยทำแบ่งหน้า
const MAX_ROWS = 200;

const cellClass = "px-4 py-3";
const actionButton =
  "cursor-pointer px-3 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-wait disabled:opacity-60";
const saveButton = `${actionButton} bg-sidebar-active text-white hover:bg-green-700`;
const plainButton = `${actionButton} text-secondary hover:bg-gray-100`;
// บรรทัดแรกของทุกช่องสูงเท่ากัน 34px แบบตารางผู้บริหาร
const line = "flex min-h-8.5 items-center";

// "6/9" -> ["6", "9"]
function splitClassroom(classroom: string | null): [string, string] {
  const [grade = "", room = ""] = (classroom ?? "").split("/");
  return [grade, room];
}

// ขึ้นปีการศึกษาใหม่: ลบนักเรียนทั้งหมดแล้วค่อยนำเข้าไฟล์รายชื่อใหม่
// ลบแล้วกู้คืนไม่ได้: ต้องพิมพ์ข้อความยืนยันให้ตรงก่อน (server เช็คข้อความเดียวกันอีกรอบ)
export function ClearStudentsButton({ count }: { count: number }): React.JSX.Element {
  const [pending, setPending] = useState(false);

  async function clearAll(): Promise<void> {
    const { isConfirmed, value } = await Swal.fire({
      icon: "warning",
      title: "ล้างข้อมูลนักเรียนทั้งหมด?",
      html: `นักเรียนทั้ง <b>${count} คน</b> จะถูกลบและเข้าสู่ระบบไม่ได้อีก กู้คืนไม่ได้<br>พิมพ์ <b>${CLEAR_STUDENTS_CONFIRM}</b> เพื่อยืนยัน`,
      input: "text",
      inputPlaceholder: CLEAR_STUDENTS_CONFIRM,
      inputValidator: (v) => (v === CLEAR_STUDENTS_CONFIRM ? null : `พิมพ์ "${CLEAR_STUDENTS_CONFIRM}" ให้ตรง`),
      showCancelButton: true,
      confirmButtonText: "ลบนักเรียนทั้งหมด",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "var(--color-red-600)",
      reverseButtons: true,
      focusCancel: true,
    });
    if (!isConfirmed) return;
    setPending(true);
    try {
      const result = await deleteAllStudentsAction(value);
      await Swal.fire({ icon: result.ok ? "success" : "error", text: result.message });
    } catch {
      await Swal.fire({ icon: "error", text: "ล้างข้อมูลไม่สำเร็จ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={clearAll}
      disabled={pending}
      className={`${actionButton} border border-red-600 text-red-600 hover:bg-red-50`}
    >
      {pending ? "กำลังล้างข้อมูล..." : "ล้างข้อมูลนักเรียน"}
    </button>
  );
}

export function StudentTable({ students }: { students: StudentRowData[] }): React.JSX.Element {
  const [grade, setGrade] = useState("");
  const [room, setRoom] = useState("");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const filtered = students.filter((s) => {
    const [g, r] = splitClassroom(s.classroom);
    return (
      (!grade || g === grade) &&
      (!room || r === room) &&
      (!q || s.fullName.toLowerCase().includes(q) || (s.studentCode ?? "").toLowerCase().includes(q))
    );
  });
  const shown = filtered.slice(0, MAX_ROWS);

  return (
    <>
      <div className="grid gap-3 px-6 pb-4 sm:grid-cols-[9rem_9rem_1fr]">
        <ChoiceSelect
          id="student-filter-grade"
          clearable
          placeholder="ทุกชั้น"
          options={GRADE_OPTIONS}
          value={grade}
          onChange={setGrade}
        />
        <ChoiceSelect
          id="student-filter-room"
          clearable
          placeholder="ทุกห้อง"
          options={ROOM_OPTIONS}
          value={room}
          onChange={setRoom}
        />
        <input
          type="search"
          aria-label="ค้นหาชื่อหรือรหัสนักเรียน"
          placeholder="ค้นหาชื่อหรือรหัสนักเรียน"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={inputField}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ไม่พบนักเรียนที่ตรงกับตัวกรอง</p>
      ) : (
        <div className="overflow-x-auto">
          {/* จอเล็กกว่า md: แต่ละแถวเป็นการ์ด ซ่อนหัวตาราง ไม่ต้องเลื่อนซ้ายขวา */}
          <table className="w-full text-left text-sm max-md:block">
            <thead className="border-line text-secondary border-b max-md:hidden">
              <tr>
                <th scope="col" className={`${cellClass} w-24 font-medium`}>ชั้น/ห้อง</th>
                <th scope="col" className={`${cellClass} w-20 font-medium`}>เลขที่</th>
                <th scope="col" className={`${cellClass} font-medium`}>รหัสนักเรียน</th>
                <th scope="col" className={`${cellClass} font-medium`}>ชื่อ-นามสกุล</th>
                <th scope="col" className={`${cellClass} text-right font-medium`}>จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-line text-ink divide-y max-md:mx-6 max-md:block max-md:border-t max-md:border-line">
              {shown.map((s) => (
                <StudentRow key={s.id} student={s} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > MAX_ROWS && (
        <p className="text-muted px-6 py-4 text-sm">
          แสดง {MAX_ROWS} จาก {filtered.length} คน เลือกชั้น/ห้องหรือค้นหาเพื่อดูคนอื่น
        </p>
      )}
    </>
  );
}

function StudentRow({ student }: { student: StudentRowData }): React.JSX.Element {
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<StudentState | null>(null);
  const [edit, setEdit] = useState<StudentValues>(EMPTY_STUDENT);
  const [grade, room] = splitClassroom(student.classroom);
  const editForm = `student-edit-${student.id}`;

  // เติมค่าเดิม: ฟอร์มขึ้นทันทีด้วยข้อมูลในตาราง ส่วนเลขบัตรขอจาก server ทีละคนแล้วเติมตามมา
  async function openEdit(): Promise<void> {
    setResult(null);
    setEditing(true);
    setLoading(true);
    setEdit({
      student_code: student.studentCode ?? "",
      citizen_id: "",
      name_prefix: student.namePrefix,
      first_name: student.firstName,
      last_name: student.lastName,
      grade,
      room,
      roll_number: student.rollNumber ? String(student.rollNumber) : "",
    });
    try {
      const res = await getStudentCitizenIdAction(student.id);
      // ถ้าผู้ใช้พิมพ์เลขบัตรไปก่อนข้อมูลมาถึง ไม่เขียนทับ
      if (res.ok) setEdit((prev) => ({ ...prev, citizen_id: prev.citizen_id || (res.citizenId ?? "") }));
      else {
        setEditing(false);
        setResult(res);
      }
    } catch {
      setEditing(false);
      setResult({ ok: false, message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่" });
    } finally {
      setLoading(false);
    }
  }

  async function run(action: () => Promise<StudentState>): Promise<void> {
    setPending(true);
    setResult(null);
    try {
      const res = await action();
      setResult(res);
      if (res.ok) setEditing(false);
    } catch {
      setResult({ ok: false, message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  // ถามก่อนลบ: ลบแล้วกู้คืนไม่ได้
  async function confirmDelete(): Promise<void> {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title: "ลบบัญชีนักเรียน?",
      text: `${student.fullName} (${student.studentCode}) จะเข้าสู่ระบบไม่ได้อีก และกู้คืนไม่ได้`,
      showCancelButton: true,
      confirmButtonText: "ลบบัญชี",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "var(--color-red-600)",
      reverseButtons: true,
      focusCancel: true,
    });
    if (isConfirmed) await run(() => deleteStudentAction(student.id));
  }

  function submitEdit(e: SubmitEvent<HTMLFormElement>): void {
    e.preventDefault();
    void run(() => updateStudentAction({ id: student.id, ...edit }));
  }

  const classLabel = student.classroom ? `ม.${student.classroom}` : "-";
  // แถวย่อย (ฟอร์มแก้ไข, ข้อความ) อยู่ติดแถวหลัก: ไม่ต้องมีเส้นคั่นของ divide-y
  const joined = editing || !!result ? "border-b-0" : "";

  return (
    <>
      <tr className={`align-top ${joined} max-md:flex max-md:flex-col max-md:gap-2 max-md:py-4`}>
        <td className={`${cellClass} max-md:hidden`}>
          <div className={line}>{classLabel}</div>
        </td>
        <td className={`${cellClass} max-md:hidden`}>
          <div className={line}>{student.rollNumber ?? "-"}</div>
        </td>
        {/* การ์ดไม่มีหัวตาราง: ใส่ป้าย "รหัสนักเรียน" นำหน้าแทน */}
        <td className={`${cellClass} font-mono max-md:order-2 max-md:p-0`}>
          <div
            className={`${line} max-md:before:text-muted max-md:before:mr-2 max-md:before:font-sans max-md:before:content-['รหัสนักเรียน']`}
          >
            {student.studentCode}
          </div>
        </td>
        <td className={`${cellClass} max-md:order-1 max-md:p-0`}>
          <div className={`${line} flex-wrap gap-x-2`}>
            <span className="max-md:font-medium">{student.fullName}</span>
            <span className="text-muted md:hidden">
              {classLabel} เลขที่ {student.rollNumber ?? "-"}
            </span>
          </div>
        </td>
        <td className={`${cellClass} whitespace-nowrap text-right max-md:order-3 max-md:p-0 max-md:text-left`}>
          <div className="inline-flex min-h-8.5 flex-wrap items-center gap-1 max-md:-ml-3">
            <button
              type="button"
              disabled={pending || editing}
              onClick={() => void openEdit()}
              className={plainButton}
            >
              แก้ไข
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => void confirmDelete()}
              className={`${actionButton} text-red-600 hover:bg-red-50`}
            >
              {pending && !editing ? "กำลังลบ..." : "ลบ"}
            </button>
          </div>
        </td>
      </tr>

      {editing && (
        <tr className={`${result ? "border-b-0" : ""} max-md:block max-md:pb-4`}>
          <td colSpan={5} className={`${cellClass} pt-0 max-md:block max-md:p-0`}>
            <form id={editForm} onSubmit={submitEdit} className="space-y-4 bg-gray-50 p-4">
              <StudentFields idPrefix={editForm} values={edit} onChange={setEdit} disabled={pending} compact />
              <div className="flex justify-end gap-2">
                <button type="button" disabled={pending} onClick={() => setEditing(false)} className={plainButton}>
                  ยกเลิก
                </button>
                {/* รอเลขบัตรเดิมก่อนค่อยให้บันทึก */}
                <button type="submit" disabled={pending || loading} className={saveButton}>
                  {pending ? "กำลังบันทึก..." : loading ? "กำลังโหลดเลขบัตร..." : "บันทึก"}
                </button>
              </div>
            </form>
          </td>
        </tr>
      )}

      {result && (
        <tr className="max-md:block max-md:pb-4">
          <td colSpan={5} className={`${cellClass} pt-0 max-md:block max-md:p-0`}>
            <p role={result.ok ? "status" : "alert"} className={`text-sm ${result.ok ? "text-green-700" : "text-red-600"}`}>
              {result.message}
            </p>
          </td>
        </tr>
      )}
    </>
  );
}
