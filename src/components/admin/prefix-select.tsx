"use client";
import Select from "react-select";

// ช่องกรอกของฟอร์มบัญชีผู้บริหาร: ไม่มี shadow ตอน focus เปลี่ยนแค่สีขอบ
export const inputField =
  "w-full border border-gray-400 bg-white py-2.5 px-4 text-ink outline-none focus:border-brand disabled:bg-gray-100";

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

// คำนำหน้าชื่อ (react-select): ใช้ทั้งฟอร์มเพิ่มบัญชีและตอนแก้ไขในตาราง
export function PrefixSelect({ id, value, onChange, disabled, required, menuPosition, compact }: Props): React.JSX.Element {
  return (
    <Select
      inputId={id}
      instanceId={id}
      name="name_prefix"
      required={required}
      isSearchable={false}
      isDisabled={disabled}
      menuPosition={menuPosition}
      placeholder="เลือก"
      options={prefixOptions}
      value={prefixOptions.find((o) => o.value === value) ?? null}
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
