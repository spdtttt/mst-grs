"use client";
import { useSyncExternalStore } from "react";
import Select from "react-select";

const noSubscribe = (): (() => void) => () => {};

// ช่องกรอกของฟอร์มบัญชีผู้บริหาร: ไม่มี shadow ตอน focus เปลี่ยนแค่สีขอบ
export const inputField =
  "w-full border border-gray-400 bg-white py-2.5 px-4 text-ink outline-none focus:border-brand disabled:bg-gray-100";
// compact: ช่องในแถวแก้ไขของตาราง สูง 34px เท่ากับตารางผู้บริหาร
export const compactField =
  "w-full border border-gray-400 bg-white py-1.5 px-4 text-ink outline-none focus:border-brand disabled:bg-gray-100";
export const labelClass = "mb-2 block text-sm text-gray-800";

export type Option = { value: string; label: string };

const prefixOptions = ["นาย", "นาง", "นางสาว", "ดร.", "ว่าที่ร้อยตรี"].map((p) => ({ value: p, label: p }));

type Props = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  // "fixed": ใช้ในตาราง ไม่งั้นเมนูถูกตัดโดย overflow-x-auto ของกล่องตาราง
  menuPosition?: "absolute" | "fixed";
  // compact: สูง 34px เท่ากับ inputField ในตาราง (ปกติ 46px เท่ากับฟอร์มเพิ่มบัญชี)
  compact?: boolean;
};

type ChoiceProps = Props & {
  options: Option[];
  name?: string;
  placeholder?: string;
  // มีปุ่ม x ล้างค่า (ใช้กับตัวกรอง: ค่าว่าง = ทั้งหมด)
  clearable?: boolean;
  // พิมพ์ค้นหาในรายการได้ (รายการยาว เช่นรายชื่อครู)
  searchable?: boolean;
  // ชื่อของช่องสำหรับโปรแกรมอ่านหน้าจอ เมื่อไม่มี <label> ผูกกับ id
  ariaLabel?: string;
  // ความสูงสูงสุดของเมนู (ปกติ 300px): ใน popup ที่เลื่อนหน้าไม่ได้ เมนูยาวจะเลยขอบล่างของจอเตี้ย
  maxMenuHeight?: number;
};

// react-select หน้าตาเดียวกับ input: ใช้กับคำนำหน้าชื่อ ชั้น ห้อง และตัวกรองในตาราง
export function ChoiceSelect({
  id, value, onChange, disabled, required, menuPosition, compact, options, name, placeholder = "เลือก", clearable, searchable, ariaLabel,
  maxMenuHeight,
}: ChoiceProps): React.JSX.Element {
  // ค่าที่ไม่อยู่ในตัวเลือก (เช่นข้อมูลจากไฟล์นำเข้า) ยังต้องแสดง ไม่งั้นกดแก้ไขแล้วช่องว่าง
  const all = value && !options.some((o) => o.value === value) ? [{ value, label: value }, ...options] : options;
  const selected = all.find((o) => o.value === value) ?? null;
  // react-select (emotion) ใส่ <style> คนละที่กันระหว่าง HTML จาก server กับตอน hydrate: error "Hydration failed"
  // จึงเรนเดอร์ react-select เฉพาะในเบราว์เซอร์ ระหว่างนั้นแสดงกล่องขนาดเท่ากันแทน หน้าไม่กระตุก
  const isClient = useSyncExternalStore(noSubscribe, () => true, () => false);
  if (!isClient)
    return (
      <div
        className={`flex items-center border border-gray-400 bg-white px-2.5 ${compact ? "h-8.5" : "h-11.5"} ${selected ? "text-ink" : "text-gray-500"}`}
      >
        {selected?.label ?? placeholder}
      </div>
    );
  return (
    <Select
      inputId={id}
      instanceId={id}
      aria-label={ariaLabel}
      name={name}
      required={required}
      isSearchable={searchable ?? false}
      noOptionsMessage={() => "ไม่พบรายการ"}
      isClearable={clearable}
      isDisabled={disabled}
      menuPosition={menuPosition}
      maxMenuHeight={maxMenuHeight}
      placeholder={placeholder}
      options={all}
      value={selected}
      onChange={(o) => onChange(o?.value ?? "")}
      // ให้หน้าตาเหมือน input ข้างๆ: สูงเท่ากัน มุมเหลี่ยม ไม่มี shadow ตอน focus
      styles={{
        control: (base, state) => ({
          ...base,
          minHeight: compact ? 34 : 46,
          borderRadius: 0,
          boxShadow: "none",
          borderColor: state.isFocused ? "var(--color-brand)" : "var(--color-gray-400)",
          "&:hover": { borderColor: "var(--color-brand)" },
        }),
        // ลูกศรปกติ padding 8px สูงเกิน 34px
        dropdownIndicator: (base) => (compact ? { ...base, padding: 6 } : base),
        clearIndicator: (base) => (compact ? { ...base, padding: 6 } : base),
        valueContainer: (base) => (compact ? { ...base, padding: "0 8px" } : base),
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
  );
}

// คำนำหน้าชื่อ (react-select): ใช้ทั้งฟอร์มเพิ่มบัญชีและตอนแก้ไขในตาราง
export function PrefixSelect(props: Props): React.JSX.Element {
  return <ChoiceSelect {...props} name="name_prefix" options={prefixOptions} />;
}
