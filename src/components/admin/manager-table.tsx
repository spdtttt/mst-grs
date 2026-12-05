"use client";
import { useState, type SubmitEvent } from "react";
import { IoEye, IoEyeOff } from "react-icons/io5";
import Swal from "sweetalert2";
import {
  deleteManagerAction,
  setManagerPasswordAction,
  updateManagerAction,
  type CreateManagerState,
} from "@/src/app/admin/managers/actions";
import { PrefixSelect } from "@/src/components/admin/prefix-select";

export type ManagerRowData = {
  id: string;
  namePrefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  username: string | null;
};

const cellClass = "px-4 py-3";
const actionButton =
  "cursor-pointer px-3 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-wait disabled:opacity-60";
const saveButton = `${actionButton} bg-sidebar-active text-white hover:bg-green-700`;
const plainButton = `${actionButton} text-secondary hover:bg-gray-100`;
// py-1.5 + text-sm ของตาราง = สูง 34px เท่ากับ PrefixSelect แบบ compact
// บรรทัดแรกของทุกช่องสูง 34px เท่า input: กดแก้ไขแล้วข้อความ/ปุ่มไม่ขยับ (แถวชิดบนเสมอ ถ้าสูงขึ้นก็ขยายลงล่าง)
const line = "flex min-h-8.5 items-center";
const inputField = "w-full border border-gray-400 bg-white py-1.5 px-4 text-ink outline-none focus:border-brand disabled:bg-gray-100";

export function ManagerTable({ managers }: { managers: ManagerRowData[] }): React.JSX.Element {
  return (
    <div className="overflow-x-auto">
      {/* จอเล็กกว่า md: แต่ละแถวเป็นการ์ด (ตาราง/แถว/ช่องเป็น block) ซ่อนหัวตาราง ไม่ต้องเลื่อนซ้ายขวา */}
      <table className="w-full text-left text-sm max-md:block">
        <thead className="border-line text-secondary border-b max-md:hidden">
          <tr>
            <th scope="col" className={`${cellClass} w-16 font-medium`}>ลำดับ</th>
            <th scope="col" className={`${cellClass} font-medium`}>ชื่อ-นามสกุล</th>
            <th scope="col" className={`${cellClass} font-medium`}>ชื่อผู้ใช้</th>
            <th scope="col" className={`${cellClass} text-right font-medium`}>จัดการ</th>
          </tr>
        </thead>
        {/* จอเล็ก: เยื้องเข้า mx-6 เท่าหัวข้อ เส้นคั่นจึงไม่ยาวเต็มกล่อง; border-line ต้องใส่เอง ไม่งั้นเส้นใช้สีตัวอักษร (เกือบดำ) */}
        <tbody className="divide-line text-ink divide-y max-md:mx-6 max-md:block max-md:border-t max-md:border-line">
          {managers.map((m, i) => (
            <ManagerRow key={m.id} index={i + 1} manager={m} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Mode = "view" | "edit" | "password";

function ManagerRow({ index, manager }: { index: number; manager: ManagerRowData }): React.JSX.Element {
  const [mode, setMode] = useState<Mode>("view");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<CreateManagerState | null>(null);
  const [edit, setEdit] = useState({ name_prefix: "", first_name: "", last_name: "", username: "" });
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  // input ในแถวผูกกับ <form> ด้วย attribute form: <form> ครอบ <tr> ไม่ได้ แต่ยังกด Enter ส่งได้และตรวจ required ได้
  const editForm = `manager-edit-${manager.id}`;
  const passwordForm = `manager-password-${manager.id}`;

  function open(next: Mode): void {
    setMode(next);
    setResult(null);
    setPassword("");
    setVisible(false);
    if (next === "edit")
      setEdit({
        name_prefix: manager.namePrefix,
        first_name: manager.firstName,
        last_name: manager.lastName,
        username: manager.username ?? "",
      });
  }

  async function run(action: () => Promise<CreateManagerState>): Promise<void> {
    setPending(true);
    setResult(null);
    try {
      const res = await action();
      setResult(res);
      if (res.ok) {
        setMode("view");
        setPassword("");
      }
    } catch {
      setResult({ ok: false, message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  // ถามก่อนลบ: ลบแล้วกู้คืนไม่ได้ และผู้บริหารที่ login อยู่จะหลุดทันที
  async function confirmDelete(): Promise<void> {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title: "ลบบัญชีผู้บริหาร?",
      text: `${manager.fullName} (${manager.username}) จะเข้าสู่ระบบไม่ได้อีก และกู้คืนไม่ได้`,
      showCancelButton: true,
      confirmButtonText: "ลบบัญชี",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "var(--color-red-600)",
      reverseButtons: true,
      focusCancel: true,
    });
    if (isConfirmed) await run(() => deleteManagerAction(manager.id));
  }

  function submitEdit(e: SubmitEvent<HTMLFormElement>): void {
    e.preventDefault();
    void run(() => updateManagerAction({ id: manager.id, ...edit }));
  }

  function submitPassword(e: SubmitEvent<HTMLFormElement>): void {
    e.preventDefault();
    void run(() => setManagerPasswordAction({ id: manager.id, password }));
  }

  const editing = mode === "edit";
  // แถวย่อย (ช่องรหัสผ่าน, ข้อความ) อยู่ติดแถวหลัก: ไม่ต้องมีเส้นคั่นของ divide-y
  const joined = (more: boolean): string => (more ? "border-b-0" : "");

  return (
    <>
      <tr
        className={`align-top ${joined(mode === "password" || !!result)} max-md:flex max-md:flex-col max-md:gap-2 max-md:py-4`}
      >
        <td className={`${cellClass} text-muted max-md:hidden`}>
          <div className={line}>{index}</div>
        </td>
        <td className={`${cellClass} max-md:p-0 max-md:font-medium`}>
          {editing ? (
            <div className="grid gap-2 sm:max-md:grid-cols-[8rem_1fr_1fr] md:min-w-56 xl:grid-cols-[9rem_1fr_1fr]">
              <PrefixSelect
                id={`${editForm}-prefix`}
                menuPosition="fixed"
                compact
                disabled={pending}
                value={edit.name_prefix}
                onChange={(name_prefix) => setEdit({ ...edit, name_prefix })}
              />
              <input
                form={editForm}
                aria-label="ชื่อจริง"
                required
                maxLength={128}
                disabled={pending}
                value={edit.first_name}
                onChange={(e) => setEdit({ ...edit, first_name: e.target.value })}
                className={inputField}
              />
              <input
                form={editForm}
                aria-label="นามสกุล"
                required
                maxLength={128}
                disabled={pending}
                value={edit.last_name}
                onChange={(e) => setEdit({ ...edit, last_name: e.target.value })}
                className={inputField}
              />
            </div>
          ) : (
            <div className={line}>{manager.fullName}</div>
          )}
        </td>
        {/* การ์ดไม่มีหัวตาราง: ใส่ป้าย "ชื่อผู้ใช้" นำหน้าแทน */}
        <td
          className={`${cellClass} font-mono max-md:p-0`}
        >
          <div
            className={`${line} max-md:before:text-muted max-md:before:mr-2 max-md:before:shrink-0 max-md:before:font-sans max-md:before:content-['ชื่อผู้ใช้']`}
          >
            {editing ? (
              <input
                form={editForm}
                aria-label="ชื่อผู้ใช้"
                required
                autoComplete="off"
                spellCheck={false}
                pattern="[A-Za-z0-9._\-]{3,40}"
                title="ยาว 3-40 ตัว ใช้ได้เฉพาะ a-z A-Z 0-9 . _ -"
                maxLength={40}
                disabled={pending}
                value={edit.username}
                onChange={(e) => setEdit({ ...edit, username: e.target.value })}
                className={`${inputField} min-w-40`}
              />
            ) : (
              manager.username
            )}
          </div>
        </td>
        <td className={`${cellClass} whitespace-nowrap text-right max-md:p-0 max-md:text-left`}>
          {editing ? (
            <form id={editForm} onSubmit={submitEdit} className="inline-flex min-h-8.5 items-center gap-2">
              <button type="submit" disabled={pending} className={saveButton}>
                {pending ? "กำลังบันทึก..." : "บันทึก"}
              </button>
              <button type="button" disabled={pending} onClick={() => open("view")} className={plainButton}>
                ยกเลิก
              </button>
            </form>
          ) : (
            <div className="inline-flex min-h-8.5 flex-wrap items-center gap-1 max-md:-ml-3">
              <button type="button" disabled={pending} onClick={() => open("edit")} className={plainButton}>
                แก้ไข
              </button>
              <button type="button" disabled={pending} onClick={() => open("password")} className={plainButton}>
                ตั้งรหัสผ่าน
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => void confirmDelete()}
                className={`${actionButton} text-red-600 hover:bg-red-50`}
              >
                {pending && mode === "view" ? "กำลังลบ..." : "ลบ"}
              </button>
            </div>
          )}
        </td>
      </tr>

      {mode === "password" && (
        <tr className={`${joined(!!result)} max-md:block max-md:pb-4`}>
          <td className="max-md:hidden" />
          <td colSpan={3} className={`${cellClass} pt-0 max-md:block max-md:p-0`}>
            <form id={passwordForm} onSubmit={submitPassword} className="flex flex-wrap items-center gap-2">
              <label htmlFor={`${passwordForm}-input`} className="text-secondary text-sm">
                รหัสผ่านใหม่ของ {manager.username}
              </label>
              <div className="relative w-full sm:w-64">
                {/* new-password: เบราว์เซอร์จะไม่เติมรหัสผ่านของ admin ให้ */}
                <input
                  id={`${passwordForm}-input`}
                  type={visible ? "text" : "password"}
                  autoComplete="new-password"
                  autoFocus
                  required
                  minLength={8}
                  maxLength={128}
                  placeholder="อย่างน้อย 8 ตัว"
                  disabled={pending}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputField} pr-11`}
                />
                <button
                  type="button"
                  aria-label={visible ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                  aria-pressed={visible}
                  onClick={() => setVisible(!visible)}
                  className="text-secondary absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 focus-visible:ring-2 focus-visible:ring-brand"
                >
                  {visible ? <IoEye size={20} /> : <IoEyeOff size={20} />}
                </button>
              </div>
              <button type="submit" disabled={pending} className={saveButton}>
                {pending ? "กำลังบันทึก..." : "บันทึกรหัสผ่าน"}
              </button>
              <button type="button" disabled={pending} onClick={() => open("view")} className={plainButton}>
                ยกเลิก
              </button>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}
