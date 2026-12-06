"use client";
import { useState, type SubmitEvent } from "react";
import Swal from "sweetalert2";
import {
  getAcademicCitizenIdAction,
  removeAcademicAction,
  updateAcademicAction,
  type AcademicState,
} from "@/src/app/admin/academics/actions";
import { inputField } from "@/src/components/admin/prefix-select";
import { AcademicFields, EMPTY_ACADEMIC, type AcademicValues } from "@/src/components/admin/academic-form";

export type AcademicRowData = {
  id: string;
  namePrefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  // เป็นครูด้วย (role หลัก teacher): ถอดแล้วยังเป็นครูอยู่
  isTeacher: boolean;
  learningSubjectGroup: string | null;
  // ตั้งรหัสผ่านแล้ว (ไม่ส่ง hash มาที่ client)
  registered: boolean;
};

const cellClass = "px-4 py-3";
const actionButton =
  "cursor-pointer px-3 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-60";
const saveButton = `${actionButton} bg-sidebar-active text-white hover:bg-green-700`;
const plainButton = `${actionButton} text-secondary hover:bg-gray-100`;
// บรรทัดแรกของทุกช่องสูงเท่ากัน 34px แบบตารางผู้บริหาร
const line = "flex min-h-8.5 items-center";

export function AcademicTable({ academics }: { academics: AcademicRowData[] }): React.JSX.Element {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtered = academics.filter((a) => !q || a.fullName.toLowerCase().includes(q));

  return (
    <>
      <div className="px-6 pb-4">
        <input
          type="search"
          aria-label="ค้นหาชื่อฝ่ายวัดผล"
          placeholder="ค้นหาชื่อ"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={inputField}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="text-muted px-6 pb-6 text-sm">ไม่พบชื่อที่ค้นหา</p>
      ) : (
        <div className="overflow-x-auto">
          {/* จอเล็กกว่า md: แต่ละแถวเป็นการ์ด ซ่อนหัวตาราง ไม่ต้องเลื่อนซ้ายขวา */}
          <table className="w-full text-left text-sm max-md:block">
            <thead className="border-line text-secondary border-b max-md:hidden">
              <tr>
                <th scope="col" className={`${cellClass} w-16 font-medium`}>ลำดับ</th>
                <th scope="col" className={`${cellClass} font-medium`}>ชื่อ-นามสกุล</th>
                <th scope="col" className={`${cellClass} font-medium`}>ประเภท</th>
                <th scope="col" className={`${cellClass} font-medium`}>สถานะ</th>
                <th scope="col" className={`${cellClass} text-right font-medium`}>จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-line text-ink divide-y max-md:mx-6 max-md:block max-md:border-t max-md:border-line">
              {filtered.map((a, i) => (
                <AcademicRow key={a.id} index={i + 1} academic={a} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function AcademicRow({ index, academic }: { index: number; academic: AcademicRowData }): React.JSX.Element {
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<AcademicState | null>(null);
  const [edit, setEdit] = useState<AcademicValues>(EMPTY_ACADEMIC);
  const editForm = `academic-edit-${academic.id}`;

  // เติมค่าเดิม: ฟอร์มขึ้นทันทีด้วยข้อมูลในตาราง ส่วนเลขบัตรขอจาก server ทีละคนแล้วเติมตามมา
  async function openEdit(): Promise<void> {
    setResult(null);
    setEditing(true);
    setLoading(true);
    setEdit({
      citizen_id: "",
      name_prefix: academic.namePrefix,
      first_name: academic.firstName,
      last_name: academic.lastName,
      password: "",
    });
    try {
      const res = await getAcademicCitizenIdAction(academic.id);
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

  async function run(action: () => Promise<AcademicState>): Promise<void> {
    setPending(true);
    setResult(null);
    try {
      const res = await action();
      setResult(res);
      if (res.ok) {
        setEditing(false);
        // ไม่ให้รหัสผ่านค้างอยู่ใน state
        setEdit(EMPTY_ACADEMIC);
      }
    } catch {
      setResult({ ok: false, message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  // ถามก่อนถอด: ครูยังเข้าระบบในฐานะครูได้ ส่วนคนที่ไม่ใช่ครูจะไม่เหลือบทบาท บัญชีจึงถูกลบ
  async function confirmRemove(): Promise<void> {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title: "ถอดออกจากฝ่ายวัดผล?",
      text: academic.isTeacher
        ? `${academic.fullName} จะเข้าระบบในฐานะฝ่ายวัดผลไม่ได้อีก แต่ยังเข้าในฐานะครูได้ตามเดิม`
        : `${academic.fullName} ไม่ได้เป็นครู บัญชีจะถูกลบ เข้าสู่ระบบไม่ได้อีก และกู้คืนไม่ได้`,
      showCancelButton: true,
      confirmButtonText: academic.isTeacher ? "ถอดออก" : "ลบบัญชี",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "var(--color-red-600)",
      reverseButtons: true,
      focusCancel: true,
    });
    if (isConfirmed) await run(() => removeAcademicAction(academic.id));
  }

  function submitEdit(e: SubmitEvent<HTMLFormElement>): void {
    e.preventDefault();
    void run(() => updateAcademicAction({ id: academic.id, ...edit }));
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
          <div className={line}>{academic.fullName}</div>
        </td>
        <td className={`${cellClass} max-md:p-0`}>
          <div className={`${line} max-md:text-muted`}>
            {academic.isTeacher ? `ครู${academic.learningSubjectGroup ? ` (${academic.learningSubjectGroup})` : ""}` : "ฝ่ายวัดผล (ไม่ใช่ครู)"}
          </div>
        </td>
        <td className={`${cellClass} whitespace-nowrap max-md:p-0`}>
          <div className={line}>
            {academic.registered ? (
              <span className="text-green-700">เข้าสู่ระบบได้</span>
            ) : (
              // ครูที่ยังไม่ลงทะเบียนไม่มีรหัสผ่าน: ต้องลงทะเบียนครูก่อนถึงจะเข้าในฐานะฝ่ายวัดผลได้
              <span className="text-muted">ครูยังไม่ได้ลงทะเบียน</span>
            )}
          </div>
        </td>
        <td className={`${cellClass} whitespace-nowrap text-right max-md:p-0 max-md:text-left`}>
          <div className="inline-flex min-h-8.5 flex-wrap items-center gap-1 max-md:-ml-3">
            <button type="button" disabled={pending || editing} onClick={() => void openEdit()} className={plainButton}>
              แก้ไข
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => void confirmRemove()}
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
              {academic.isTeacher && (
                <p className="text-muted text-sm">แก้ที่นี่จะเปลี่ยนข้อมูลในบัญชีครูด้วย (คนเดียวกัน) รหัสผ่านรีเซ็ตได้ที่หน้ารายชื่อครู</p>
              )}
              <AcademicFields
                idPrefix={editForm}
                values={edit}
                onChange={setEdit}
                disabled={pending}
                compact
                password={academic.isTeacher ? "none" : "optional"}
              />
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
