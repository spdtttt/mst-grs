"use client";
import { useState, type SubmitEvent } from "react";
import { IoEye, IoEyeOff } from "react-icons/io5";
import Select from "react-select";
import { createManagerAction } from "@/src/app/admin/managers/actions";

const inputField =
  "w-full border border-gray-400 bg-white py-2.5 px-4 text-ink outline-none focus:border-brand disabled:bg-gray-100";
const labelClass = "mb-2 block text-sm text-gray-800";

const prefixOptions = ["นาย", "นาง", "นางสาว", "ดร.", "ว่าที่ร้อยตรี"].map((p) => ({ value: p, label: p }));

const EMPTY = { name_prefix: "", first_name: "", last_name: "", username: "", password: "" };

// ฟอร์มเพิ่มบัญชีผู้บริหาร: ค่าเก็บใน state (ไม่ใช้ form action) ส่งไม่ผ่านแล้วค่าที่กรอกไว้ยังอยู่
export function ManagerForm(): React.JSX.Element {
  const [values, setValues] = useState(EMPTY);
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const field = (key: keyof typeof EMPTY): React.InputHTMLAttributes<HTMLInputElement> => ({
    id: `manager-${key}`,
    name: key,
    required: true,
    disabled: pending,
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>): void => setValues({ ...values, [key]: e.target.value }),
    className: inputField,
  });

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setPending(true);
    setResult(null);
    try {
      const res = await createManagerAction({ ...values, role: "manager" });
      setResult(res);
      // สำเร็จแล้วล้างฟอร์ม พร้อมเพิ่มคนถัดไป และไม่ให้รหัสผ่านค้างอยู่ในหน้า
      if (res.ok) {
        setValues(EMPTY);
        setVisible(false);
      }
    } catch {
      setResult({ ok: false, message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 bg-white p-6">
      <h2 className="text-lg font-medium text-ink">เพิ่มบัญชีผู้บริหาร</h2>

      <div className="grid gap-4 sm:grid-cols-[10rem_1fr_1fr]">
        <div>
          <label htmlFor="manager-name_prefix" className={labelClass}>คำนำหน้าชื่อ</label>
          <Select
            inputId="manager-name_prefix"
            instanceId="manager-name_prefix"
            name="name_prefix"
            required
            isSearchable={false}
            isDisabled={pending}
            placeholder="เลือก"
            options={prefixOptions}
            value={prefixOptions.find((o) => o.value === values.name_prefix) ?? null}
            onChange={(o) => setValues({ ...values, name_prefix: o?.value ?? "" })}
            // ให้หน้าตาเหมือน input ข้างๆ: สูงเท่ากัน มุมเหลี่ยม ไม่มี shadow ตอน focus
            styles={{
              control: (base, state) => ({
                ...base,
                minHeight: 46,
                borderRadius: 0,
                boxShadow: "none",
                borderColor: state.isFocused ? "var(--color-brand)" : "var(--color-gray-400)",
                "&:hover": { borderColor: "var(--color-brand)" },
              }),
            }}
            theme={(theme) => ({
              ...theme,
              colors: {
                ...theme.colors,
                primary: "var(--color-sidebar-active)",
                primary25: "var(--color-topbar-strip-ink)",
                primary50: "var(--color-brand-soft)",
                neutral80: "var(--color-ink)",
              },
            })}
          />
        </div>
        <div>
          <label htmlFor="manager-first_name" className={labelClass}>ชื่อจริง</label>
          <input {...field("first_name")} placeholder="กรอกชื่อจริง" maxLength={128} />
        </div>
        <div>
          <label htmlFor="manager-last_name" className={labelClass}>นามสกุล</label>
          <input {...field("last_name")} placeholder="กรอกนามสกุล" maxLength={128} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="manager-username" className={labelClass}>ชื่อผู้ใช้ (username)</label>
          {/* autoComplete off: ไม่ให้เบราว์เซอร์เติม username ของ admin ที่ login อยู่ */}
          <input
            {...field("username")}
            autoComplete="off"
            spellCheck={false}
            placeholder="a-z 0-9 . _ - ยาว 3-40 ตัว"
            pattern="[A-Za-z0-9._\-]{3,40}"
            title="ยาว 3-40 ตัว ใช้ได้เฉพาะ a-z A-Z 0-9 . _ -"
            maxLength={40}
          />
        </div>
        <div>
          <label htmlFor="manager-password" className={labelClass}>รหัสผ่าน</label>
          <div className="relative">
            {/* new-password: เบราว์เซอร์จะไม่เติมรหัสผ่านของ admin ให้ */}
            <input
              {...field("password")}
              type={visible ? "text" : "password"}
              autoComplete="new-password"
              placeholder="อย่างน้อย 8 ตัว"
              minLength={8}
              maxLength={128}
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
        </div>
      </div>

      {result && (
        <p role={result.ok ? "status" : "alert"} className={`text-sm ${result.ok ? "text-green-700" : "text-red-600"}`}>
          {result.message}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="bg-sidebar-active cursor-pointer px-6 py-2.5 font-medium text-white transition hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "กำลังเพิ่มบัญชี..." : "เพิ่มบัญชี"}
        </button>
      </div>
    </form>
  );
}
