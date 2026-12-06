"use client";
import { useState, type SubmitEvent } from "react";
import Swal from "sweetalert2";
import {
  deleteTeacherAction,
  getTeacherCitizenIdAction,
  resetTeacherPasswordAction,
  updateTeacherAction,
  type TeacherState,
} from "@/src/app/admin/teachers/actions";
import { ChoiceSelect, inputField } from "@/src/components/admin/prefix-select";
import { EMPTY_TEACHER, SUBJECT_GROUPS, TeacherFields, type TeacherValues } from "@/src/components/admin/teacher-form";

export type TeacherRowData = {
  id: string;
  namePrefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  learningSubjectGroup: string | null;
  // ตั้งรหัสผ่านแล้ว (ไม่ส่ง hash ของรหัสผ่านมาที่ client)
  registered: boolean;
};

const cellClass = "px-4 py-3";
const actionButton =
  "cursor-pointer px-3 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-60";
const saveButton = `${actionButton} bg-sidebar-active text-white hover:bg-green-700`;
const plainButton = `${actionButton} text-secondary hover:bg-gray-100`;
// บรรทัดแรกของทุกช่องสูงเท่ากัน 34px แบบตารางผู้บริหาร
const line = "flex min-h-8.5 items-center";

export function TeacherTable({ teachers }: { teachers: TeacherRowData[] }): React.JSX.Element {
  const [group, setGroup] = useState("");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const filtered = teachers.filter(
    (t) => (!group || t.learningSubjectGroup === group) && (!q || t.fullName.toLowerCase().includes(q)),
  );

  return (
    <>
      <div className="grid gap-3 px-6 pb-4 sm:grid-cols-[1fr_1fr]">
        <ChoiceSelect
          id="teacher-filter-group"
          clearable
          placeholder="ทุกกลุ่มสาระ"
          options={SUBJECT_GROUPS}
          value={group}
          onChange={setGroup}
        />
        <input
          type="search"
          aria-label="ค้นหาชื่อครู"
          placeholder="ค้นหาชื่อครู"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={inputField}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ไม่พบครูที่ตรงกับตัวกรอง</p>
      ) : (
        <div className="overflow-x-auto">
          {/* จอเล็กกว่า md: แต่ละแถวเป็นการ์ด ซ่อนหัวตาราง ไม่ต้องเลื่อนซ้ายขวา */}
          <table className="w-full text-left text-sm max-md:block">
            <thead className="border-line text-secondary border-b max-md:hidden">
              <tr>
                <th scope="col" className={`${cellClass} w-16 font-medium`}>ลำดับ</th>
                <th scope="col" className={`${cellClass} font-medium`}>ชื่อ-นามสกุล</th>
                <th scope="col" className={`${cellClass} font-medium`}>กลุ่มสาระการเรียนรู้</th>
                <th scope="col" className={`${cellClass} font-medium`}>สถานะ</th>
                <th scope="col" className={`${cellClass} text-right font-medium`}>จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-line text-ink divide-y max-md:mx-6 max-md:block max-md:border-t max-md:border-line">
              {filtered.map((t, i) => (
                <TeacherRow key={t.id} index={i + 1} teacher={t} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function TeacherRow({ index, teacher }: { index: number; teacher: TeacherRowData }): React.JSX.Element {
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<TeacherState | null>(null);
  const [edit, setEdit] = useState<TeacherValues>(EMPTY_TEACHER);
  const editForm = `teacher-edit-${teacher.id}`;

  // เติมค่าเดิม: ฟอร์มขึ้นทันทีด้วยข้อมูลในตาราง ส่วนเลขบัตรขอจาก server ทีละคนแล้วเติมตามมา
  async function openEdit(): Promise<void> {
    setResult(null);
    setEditing(true);
    setLoading(true);
    setEdit({
      citizen_id: "",
      name_prefix: teacher.namePrefix,
      first_name: teacher.firstName,
      last_name: teacher.lastName,
      learning_subject_group: teacher.learningSubjectGroup ?? "",
    });
    try {
      const res = await getTeacherCitizenIdAction(teacher.id);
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

  async function run(action: () => Promise<TeacherState>): Promise<void> {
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

  async function confirm(title: string, text: string, confirmButtonText: string): Promise<boolean> {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title,
      text,
      showCancelButton: true,
      confirmButtonText,
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "var(--color-red-600)",
      reverseButtons: true,
      focusCancel: true,
    });
    return isConfirmed;
  }

  // ถามก่อนรีเซ็ต: ครูจะเข้าสู่ระบบด้วยรหัสเดิมไม่ได้อีก ต้องไปตั้งใหม่ที่หน้าลงทะเบียน
  async function confirmReset(): Promise<void> {
    const ok = await confirm(
      "รีเซ็ตรหัสผ่าน?",
      `รหัสผ่านของ ${teacher.fullName} จะถูกล้าง ครูต้องไปตั้งรหัสผ่านใหม่ที่หน้าลงทะเบียน`,
      "รีเซ็ตรหัสผ่าน",
    );
    if (ok) await run(() => resetTeacherPasswordAction(teacher.id));
  }

  // ถามก่อนลบ: ลบแล้วกู้คืนไม่ได้
  async function confirmDelete(): Promise<void> {
    const ok = await confirm("ลบบัญชีครู?", `${teacher.fullName} จะเข้าสู่ระบบไม่ได้อีก และกู้คืนไม่ได้`, "ลบบัญชี");
    if (ok) await run(() => deleteTeacherAction(teacher.id));
  }

  function submitEdit(e: SubmitEvent<HTMLFormElement>): void {
    e.preventDefault();
    void run(() => updateTeacherAction({ id: teacher.id, ...edit }));
  }

  // แถวย่อย (ฟอร์มแก้ไข, ข้อความ) อยู่ติดแถวหลัก: ไม่ต้องมีเส้นคั่นของ divide-y
  const joined = editing || !!result ? "border-b-0" : "";

  return (
    <>
      <tr className={`align-top ${joined} max-md:flex max-md:flex-col max-md:gap-2 max-md:py-4`}>
        <td className={`${cellClass} text-muted max-md:hidden`}>
          <div className={line}>{index}</div>
        </td>
        <td className={`${cellClass} max-md:p-0 max-md:font-medium`}>
          <div className={line}>{teacher.fullName}</div>
        </td>
        <td className={`${cellClass} max-md:p-0`}>
          <div className={`${line} max-md:text-muted`}>{teacher.learningSubjectGroup ?? "-"}</div>
        </td>
        <td className={`${cellClass} whitespace-nowrap max-md:p-0`}>
          <div className={line}>
            {teacher.registered ? (
              <span className="text-green-700">ตั้งรหัสผ่านแล้ว</span>
            ) : (
              <span className="text-muted">ยังไม่ได้ลงทะเบียน</span>
            )}
          </div>
        </td>
        <td className={`${cellClass} whitespace-nowrap text-right max-md:p-0 max-md:text-left`}>
          <div className="inline-flex min-h-8.5 flex-wrap items-center gap-1 max-md:-ml-3">
            <button type="button" disabled={pending || editing} onClick={() => void openEdit()} className={plainButton}>
              แก้ไข
            </button>
            {/* ยังไม่ได้ลงทะเบียน = ไม่มีรหัสผ่านให้ล้าง */}
            <button
              type="button"
              disabled={pending || !teacher.registered}
              title={teacher.registered ? undefined : "ครูยังไม่ได้ตั้งรหัสผ่าน"}
              onClick={() => void confirmReset()}
              className={plainButton}
            >
              รีเซ็ตรหัสผ่าน
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => void confirmDelete()}
              className={`${actionButton} text-red-600 hover:bg-red-50`}
            >
              ลบ
            </button>
          </div>
        </td>
      </tr>

      {editing && (
        <tr className={`${result ? "border-b-0" : ""} max-md:block max-md:pb-4`}>
          <td colSpan={5} className={`${cellClass} pt-0 max-md:block max-md:p-0`}>
            <form id={editForm} onSubmit={submitEdit} className="space-y-4 bg-gray-50 p-4">
              <TeacherFields idPrefix={editForm} values={edit} onChange={setEdit} disabled={pending} compact />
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
