"use client";
import { useState, type SubmitEvent } from "react";
import { createTeacherAction } from "@/src/app/admin/teachers/actions";
import { ChoiceSelect, compactField, inputField, labelClass, type Option } from "@/src/components/admin/prefix-select";

// คำนำหน้าชุดเดียวกับหน้าลงทะเบียน (src/components/auth/register.tsx): ลงทะเบียนต้องเลือกคำนำหน้าให้ตรงกับในระบบ
export const TEACHER_PREFIXES: Option[] = ["นาย", "นาง", "นางสาว", "ว่าที่ร้อยตรี"].map((v) => ({ value: v, label: v }));

export const SUBJECT_GROUPS: Option[] = [
  "กลุ่มสาระการเรียนรู้ภาษาไทย",
  "กลุ่มสาระการเรียนรู้คณิตศาสตร์",
  "กลุ่มสาระการเรียนรู้วิทยาศาสตร์ และเทคโนโลยี",
  "กลุ่มสาระสังคมศึกษา ศาสนา และวัฒนธรรม",
  "กลุ่มสาระสุขศึกษาและพลศึกษา",
  "กลุ่มสาระศิลปศึกษา",
  "กลุ่มสาระการงานอาชีพ",
  "กลุ่มสาระภาษาต่างประเทศ",
  "แนะแนว",
].map((v) => ({ value: v, label: v }));

export const EMPTY_TEACHER = { citizen_id: "", name_prefix: "", first_name: "", last_name: "", learning_subject_group: "" };
export type TeacherValues = typeof EMPTY_TEACHER;

type FieldsProps = {
  idPrefix: string;
  values: TeacherValues;
  onChange: (values: TeacherValues) => void;
  disabled: boolean;
  compact?: boolean;
};

// ช่องกรอกข้อมูลครู: ใช้ทั้งฟอร์มเพิ่มครูและแถวแก้ไขในตาราง
export function TeacherFields({ idPrefix, values, onChange, disabled, compact }: FieldsProps): React.JSX.Element {
  const id = (key: keyof TeacherValues): string => `${idPrefix}-${key}`;
  const set = (key: keyof TeacherValues) => (value: string): void => onChange({ ...values, [key]: value });
  const field = (key: keyof TeacherValues): React.InputHTMLAttributes<HTMLInputElement> => ({
    id: id(key),
    name: key,
    required: true,
    disabled,
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>): void => set(key)(e.target.value),
    className: compact ? compactField : inputField,
  });
  const select = (key: keyof TeacherValues, options: Option[]): React.JSX.Element => (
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
        <div>
          <label htmlFor={id("learning_subject_group")} className={labelClass}>กลุ่มสาระการเรียนรู้</label>
          {select("learning_subject_group", SUBJECT_GROUPS)}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[10rem_1fr_1fr]">
        <div>
          <label htmlFor={id("name_prefix")} className={labelClass}>คำนำหน้าชื่อ</label>
          {select("name_prefix", TEACHER_PREFIXES)}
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

// ฟอร์มเพิ่มครูทีละคน: ไม่มีช่องรหัสผ่าน ครูตั้งเองที่หน้าลงทะเบียน (แบบครูที่นำเข้าจากไฟล์)
export function TeacherForm(): React.JSX.Element {
  const [values, setValues] = useState(EMPTY_TEACHER);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setPending(true);
    setResult(null);
    try {
      const res = await createTeacherAction(values);
      setResult(res);
      // สำเร็จแล้วล้างฟอร์ม แต่คงกลุ่มสาระไว้: มักเพิ่มครูในกลุ่มสาระเดียวกันต่อกัน
      if (res.ok) setValues({ ...EMPTY_TEACHER, learning_subject_group: values.learning_subject_group });
    } catch {
      setResult({ ok: false, message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 bg-white p-6">
      <h2 className="text-lg font-medium text-ink">เพิ่มครู</h2>

      <TeacherFields idPrefix="teacher" values={values} onChange={setValues} disabled={pending} />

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
          เพิ่มครู
        </button>
      </div>
    </form>
  );
}
