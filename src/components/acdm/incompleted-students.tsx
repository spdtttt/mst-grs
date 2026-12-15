import type { SearchParams } from "@/src/lib/paging";
import { StudentProgressPage } from "@/src/components/acdm/student-table";

// นักเรียนที่ยังมีรายการคงค้างที่ยังไม่ completed อย่างน้อยหนึ่งรายการ (ใช้ทั้ง /acdm และ /manager)
export function NotCompletedStudents({ searchParams }: { searchParams: SearchParams }): React.JSX.Element {
  return (
    <StudentProgressPage
      heading="นักเรียนที่แก้ตัวยังไม่ผ่าน"
      title="นักเรียนที่ยังแก้ไม่ครบ"
      done={false}
      searchParams={searchParams}
    />
  );
}
