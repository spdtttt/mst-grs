"use client";
import { useState, type SubmitEvent } from "react";
import { createStudentAction } from "@/src/app/admin/students/actions";
import { ChoiceSelect, inputField, type Option } from "@/src/components/admin/prefix-select";

const toOptions = (values: string[], label = (v: string): string => v): Option[] =>
  values.map((v) => ({ value: v, label: label(v) }));

export const STUDENT_PREFIXES = toOptions(["เด็กชาย", "เด็กหญิง", "นาย", "นางสาว"]);
export const GRADE_OPTIONS = toOptions(["1", "2", "3", "4", "5", "6"], (g) => `ม.${g}`);
export const ROOM_OPTIONS = toOptions(Array.from({ length: 10 }, (_, i) => String(i + 1)));

export const EMPTY_STUDENT = {
  student_code: "", citizen_id: "", name_prefix: "", first_name: "", last_name: "", grade: "", room: "", roll_number: "",
};
export type StudentValues = typeof EMPTY_STUDENT;

const labelClass = "mb-2 block text-sm text-gray-800";
// compact: ช่องในแถวแก้ไขของตาราง สูง 34px เท่ากับตารางผู้บริหาร
const compactField = "w-full border border-gray-400 bg-white py-1.5 px-4 text-ink outline-none focus:border-brand disabled:bg-gray-100";

type FieldsProps = {
  idPrefix: string;
  values: StudentValues;
  onChange: (values: StudentValues) => void;
  disabled: boolean;
  compact?: boolean;
};

// ช่องกรอกข้อมูลนักเรียน: ใช้ทั้งฟอร์มเพิ่มนักเรียนและแถวแก้ไขในตาราง
export function StudentFields({ idPrefix, values, onChange, disabled, compact }: FieldsProps): React.JSX.Element {
  const id = (key: keyof StudentValues): string => `${idPrefix}-${key}`;
  const set = (key: keyof StudentValues) => (value: string): void => onChange({ ...values, [key]: value });
  const field = (key: keyof StudentValues): React.InputHTMLAttributes<HTMLInputElement> => ({
    id: id(key),
    name: key,
    required: true,
    disabled,
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>): void => set(key)(e.target.value),
    className: compact ? compactField : inputField,
  });
  const select = (key: keyof StudentValues, options: Option[]): React.JSX.Element => (
    <ChoiceSelect
      id={id(key)}
      name={key}
      required
      compact={compact}
      // ในตาราง: เมนูไม่ถูกตัดโดย overflow-x-auto ของกล่องตาราง
      menuPosition={compact ? "fixed" : undefined}
      disabled={disabled}
      options={options}
      value={values[key]}
      onChange={set(key)}
    />
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={id("student_code")} className={labelClass}>รหัสนักเรียน</label>
          <input {...field("student_code")} placeholder="กรอกรหัสนักเรียน" autoComplete="off" maxLength={20} />
        </div>
        <div>
          <label htmlFor={id("citizen_id")} className={labelClass}>เลขประจำตัวประชาชน</label>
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
      </div>

      <div className="grid gap-4 sm:grid-cols-[10rem_1fr_1fr]">
        <div>
          <label htmlFor={id("name_prefix")} className={labelClass}>คำนำหน้าชื่อ</label>
          {select("name_prefix", STUDENT_PREFIXES)}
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

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label htmlFor={id("grade")} className={labelClass}>ชั้น</label>
          {select("grade", GRADE_OPTIONS)}
        </div>
        <div>
          <label htmlFor={id("room")} className={labelClass}>ห้อง</label>
          {select("room", ROOM_OPTIONS)}
        </div>
        <div>
          <label htmlFor={id("roll_number")} className={labelClass}>เลขที่</label>
          <input {...field("roll_number")} type="number" min={1} max={999} placeholder="เลขที่" />
        </div>
      </div>
    </div>
  );
}

// ฟอร์มเพิ่มนักเรียนทีละคน: ค่าเก็บใน state ส่งไม่ผ่านแล้วค่าที่กรอกไว้ยังอยู่ (แบบ ManagerForm)
export function StudentForm(): React.JSX.Element {
  const [values, setValues] = useState(EMPTY_STUDENT);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setPending(true);
    setResult(null);
    try {
      const res = await createStudentAction(values);
      setResult(res);
      // สำเร็จแล้วล้างฟอร์ม แต่คงชั้น/ห้องไว้: มักเพิ่มหลายคนในห้องเดียวกัน
      if (res.ok) setValues({ ...EMPTY_STUDENT, grade: values.grade, room: values.room });
    } catch {
      setResult({ ok: false, message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 bg-white p-6">
      <h2 className="text-lg font-medium text-ink">เพิ่มนักเรียน</h2>

      <StudentFields idPrefix="student" values={values} onChange={setValues} disabled={pending} />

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
          เพิ่มนักเรียน
        </button>
      </div>
    </form>
  );
}
