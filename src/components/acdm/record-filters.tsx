"use client";
import { ChoiceSelect } from "@/src/components/admin/prefix-select";
import { GRADE_OPTIONS, ROOM_OPTIONS } from "@/src/components/admin/student-form";
import { SearchInput, useUrlFilter } from "@/src/components/admin/url-filters";

// ตัวกรองชั้น/ห้อง/คำค้น เก็บใน query string ให้ server กรอง (เปลี่ยนตัวกรองแล้วกลับหน้าแรกเอง)
export function RecordFilters(): React.JSX.Element {
  const { get, set } = useUrlFilter();
  return (
    <div className="grid gap-3 px-6 pb-4 sm:grid-cols-[9rem_9rem_1fr]">
      <ChoiceSelect
        id="record-filter-grade"
        clearable
        placeholder="ทุกชั้น"
        options={GRADE_OPTIONS}
        value={get("grade")}
        onChange={(v) => set("grade", v)}
      />
      <ChoiceSelect
        id="record-filter-room"
        clearable
        placeholder="ทุกห้อง"
        options={ROOM_OPTIONS}
        value={get("room")}
        onChange={(v) => set("room", v)}
      />
      <SearchInput label="ค้นหาวิชา นักเรียน หรือครูผู้สอน" />
    </div>
  );
}
