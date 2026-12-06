"use client";
import { useState, type SubmitEvent } from "react";
import { IoEye, IoEyeOff } from "react-icons/io5";
import { addAcademicTeacherAction, createAcademicAction } from "@/src/app/admin/academics/actions";
import { ChoiceSelect, compactField, inputField, labelClass, type Option } from "@/src/components/admin/prefix-select";
import { TEACHER_PREFIXES } from "@/src/components/admin/teacher-form";

export const EMPTY_ACADEMIC = { citizen_id: "", name_prefix: "", first_name: "", last_name: "", password: "" };
export type AcademicValues = typeof EMPTY_ACADEMIC;

type PasswordProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  required: boolean;
  placeholder: string;
  compact?: boolean;
};

// ช่องรหัสผ่านพร้อมปุ่มแสดง/ซ่อน แบบฟอร์มผู้บริหาร
export function PasswordInput({ id, value, onChange, disabled, required, placeholder, compact }: PasswordProps): React.JSX.Element {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      {/* new-password: เบราว์เซอร์จะไม่เติมรหัสผ่านของ admin ให้ */}
      <input
        id={id}
        name="password"
        type={visible ? "text" : "password"}
        autoComplete="new-password"
        required={required}
        minLength={8}
        maxLength={128}
        placeholder={placeholder}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${compact ? compactField : inputField} pr-11`}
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
  );
}

type FieldsProps = {
  idPrefix: string;
  values: AcademicValues;
  onChange: (values: AcademicValues) => void;
  disabled: boolean;
  compact?: boolean;
  // password: "required" = ต้องตั้ง (เพิ่มคนใหม่), "optional" = เว้นว่างได้ (แก้ไข), "none" = ไม่มีช่อง (ครู)
  password: "required" | "optional" | "none";
};

// ช่องกรอกของฝ่ายวัดผลแบบคนใหม่: ใช้ทั้งฟอร์มเพิ่มและแถวแก้ไขในตาราง
export function AcademicFields({ idPrefix, values, onChange, disabled, compact, password }: FieldsProps): React.JSX.Element {
  const id = (key: keyof AcademicValues): string => `${idPrefix}-${key}`;
  const set = (key: keyof AcademicValues) => (value: string): void => onChange({ ...values, [key]: value });
  const field = (key: keyof AcademicValues): React.InputHTMLAttributes<HTMLInputElement> => ({
    id: id(key),
    name: key,
    required: true,
    disabled,
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>): void => set(key)(e.target.value),
    className: compact ? compactField : inputField,
  });

  return (
    <div className="space-y-4">
      <div className={`grid gap-4 ${password === "none" ? "" : "sm:grid-cols-2"}`}>
        <div>
          <label htmlFor={id("citizen_id")} className={labelClass}>เลขประจำตัวประชาชน (ใช้เข้าสู่ระบบ)</label>
          <input
            {...field("citizen_id")}
            placeholder="ตัวเลข 13 หลัก"
            autoComplete="off"
            inputMode="numeric"
            pattern="\d{13}"
            title="ตัวเลข 13 หลัก ไม่มีขีด"
            maxLength={13}
          />
        </div>
        {password !== "none" && (
          <div>
            <label htmlFor={id("password")} className={labelClass}>
              {password === "required" ? "รหัสผ่าน" : "รหัสผ่านใหม่ (เว้นว่าง = ไม่เปลี่ยน)"}
            </label>
            <PasswordInput
              id={id("password")}
              value={values.password}
              onChange={set("password")}
              disabled={disabled}
              required={password === "required"}
              placeholder="อย่างน้อย 8 ตัว"
              compact={compact}
            />
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-[10rem_1fr_1fr]">
        <div>
          <label htmlFor={id("name_prefix")} className={labelClass}>คำนำหน้าชื่อ</label>
          <ChoiceSelect
            id={id("name_prefix")}
            name="name_prefix"
            required
            compact={compact}
            menuPosition={compact ? "fixed" : undefined}
            disabled={disabled}
            options={TEACHER_PREFIXES}
            value={values.name_prefix}
            onChange={set("name_prefix")}
          />
        </div>
        <div>
          <label htmlFor={id("first_name")} className={labelClass}>ชื่อจริง</label>
          <input {...field("first_name")} placeholder="กรอกชื่อจริง" maxLength={128} />
        </div>
        <div>
          <label htmlFor={id("last_name")} className={labelClass}>นามสกุล</label>
          <input {...field("last_name")} placeholder="กรอกนามสกุล" maxLength={128} />
        </div>
      </div>
    </div>
  );
}

type Mode = "teacher" | "new";

const tabClass = (active: boolean): string =>
  `cursor-pointer px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
    active ? "bg-sidebar-active text-white" : "text-secondary bg-gray-100 hover:bg-gray-200"
  }`;

// เพิ่มฝ่ายวัดผล 2 แบบ: เลือกครูที่มีในระบบ (ใช้บัญชีครูเดิม) หรือเพิ่มคนใหม่พร้อมตั้งรหัสผ่าน
// teachers: ครูที่ยังไม่เป็นฝ่ายวัดผล โหลดจาก server
export function AcademicForm({ teachers }: { teachers: Option[] }): React.JSX.Element {
  const [mode, setMode] = useState<Mode>("teacher");
  const [teacherId, setTeacherId] = useState("");
  const [values, setValues] = useState(EMPTY_ACADEMIC);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  function switchMode(next: Mode): void {
    setMode(next);
    setResult(null);
  }

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setPending(true);
    setResult(null);
    try {
      const res = mode === "teacher" ? await addAcademicTeacherAction(teacherId) : await createAcademicAction(values);
      setResult(res);
      if (res.ok) {
        // สำเร็จแล้วล้างฟอร์ม และไม่ให้รหัสผ่านค้างอยู่ในหน้า
        setTeacherId("");
        setValues(EMPTY_ACADEMIC);
      }
    } catch {
      setResult({ ok: false, message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 bg-white p-6">
      <h2 className="text-lg font-medium text-ink">เพิ่มฝ่ายวัดผล</h2>

      <div role="group" aria-label="รูปแบบการเพิ่ม" className="inline-flex">
        <button type="button" aria-pressed={mode === "teacher"} onClick={() => switchMode("teacher")} className={tabClass(mode === "teacher")}>
          เลือกจากครูในระบบ
        </button>
        <button type="button" aria-pressed={mode === "new"} onClick={() => switchMode("new")} className={tabClass(mode === "new")}>
          เพิ่มคนใหม่
        </button>
      </div>

      {mode === "teacher" ? (
        <div>
          <label htmlFor="academic-teacher" className={labelClass}>ครู (พิมพ์ชื่อเพื่อค้นหา)</label>
          <ChoiceSelect
            id="academic-teacher"
            name="teacher_id"
            required
            searchable
            disabled={pending}
            placeholder={teachers.length === 0 ? "ครูทุกคนเป็นฝ่ายวัดผลแล้ว หรือยังไม่มีครูในระบบ" : "เลือกครู"}
            options={teachers}
            value={teacherId}
            onChange={setTeacherId}
          />
          <p className="text-muted mt-2 text-sm">ครูจะเข้าสู่ระบบในฐานะฝ่ายวัดผลด้วยเลขบัตรและรหัสผ่านเดียวกับตอนเป็นครู</p>
        </div>
      ) : (
        <AcademicFields idPrefix="academic" values={values} onChange={setValues} disabled={pending} password="required" />
      )}

      {result && (
        <p role={result.ok ? "status" : "alert"} className={`text-sm ${result.ok ? "text-green-700" : "text-red-600"}`}>
          {result.message}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="bg-sidebar-active cursor-pointer px-4 py-2 font-medium text-white transition hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
        >
          เพิ่มฝ่ายวัดผล
        </button>
      </div>
    </form>
  );
}
