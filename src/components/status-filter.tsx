"use client";
import type { Status } from "@/src/lib/domain";
import { ChoiceSelect } from "@/src/components/admin/prefix-select";
import { useUrlFilter } from "@/src/components/admin/url-filters";
import { STATUS } from "@/src/components/student/status";

// ตัวกรองสถานะของรายการผลการเรียน (หน้า dashboard นักเรียนและครู): ค่าอยู่ใน ?status= ให้ server กรอง, ล้างค่า = ทุกสถานะ
export function StatusFilter({ statuses }: { statuses: Status[] }): React.JSX.Element {
  const { get, set } = useUrlFilter();
  // ค่าที่หน้านี้ไม่รับ (เช่น ?status=hacked) server ไม่กรองให้: ช่องต้องว่างด้วย ไม่งั้น ChoiceSelect แสดงค่านั้นเป็นตัวเลือก
  const status = get("status");
  return (
    <div className="w-full sm:w-56">
      <ChoiceSelect
        id="status-filter"
        clearable
        ariaLabel="กรองตามสถานะ"
        placeholder="ทุกสถานะ"
        options={statuses.map((s) => ({ value: s, label: STATUS[s].label }))}
        value={statuses.includes(status as Status) ? status : ""}
        onChange={(v) => set("status", v)}
      />
    </div>
  );
}
