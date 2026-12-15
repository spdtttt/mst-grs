import type { SearchParams } from "@/src/lib/paging";
import { StudentProgressPage } from "@/src/components/acdm/student-table";

// นักเรียนที่ทุกรายการใน grade_records เป็น completed แล้ว (ใช้ทั้ง /acdm และ /manager)
// นักเรียนที่ไม่มีรายการคงค้างเลยไม่อยู่ในหน้านี้: รายชื่อมาจาก grade_records ไม่ใช่ accounts
export function CompletedStudents({ searchParams }: { searchParams: SearchParams }): React.JSX.Element {
  return (
    <StudentProgressPage
      heading="นักเรียนที่แก้ตัวผ่านแล้ว"
      title="นักเรียนที่แก้ครบทุกวิชาแล้ว"
      done
      searchParams={searchParams}
    />
  );
}
