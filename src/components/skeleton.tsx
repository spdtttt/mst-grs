// โครงหน้าระหว่างโหลด: กล่องเทากะพริบขนาดใกล้ของจริง ข้อมูลมาแล้วหน้าไม่กระโดด
// ชิ้นส่วนข้างล่างไม่มี role="status" เอง: ห่อด้วย <Loading> ครั้งเดียวต่อ fallback (PageSkeleton ห่อให้แล้ว)
// motion-reduce: ผู้ใช้ที่ตั้งลดการเคลื่อนไหวเห็นกล่องนิ่ง

const bone = "animate-pulse bg-gray-200 motion-reduce:animate-none";

function Bone({ className }: { className: string }): React.JSX.Element {
  return <div className={`${bone} ${className}`} />;
}

// บอกโปรแกรมอ่านหน้าจอว่ากำลังโหลด กล่องเทาข้างในซ่อนจาก AT
export function Loading({ children }: { children?: React.ReactNode }): React.JSX.Element {
  return (
    <div role="status">
      <span className="sr-only">กำลังโหลด...</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

// ทั้งหน้า (fallback ของ rolePage ตอนเช็ค session): หัวข้อหน้า + เนื้อหาของหน้านั้น (ไม่ส่ง = หัวข้ออย่างเดียว)
// back: หน้ารายละเอียดที่มีลิงก์ "กลับหน้าหลัก" อยู่เหนือหัวข้อ
export function PageSkeleton({ children, back = false }: { children?: React.ReactNode; back?: boolean }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <Loading>
        {back && <Bone className="mb-4 h-4 w-24" />}
        <Bone className="h-7 w-48" />
        {children && <div className="mt-6">{children}</div>}
      </Loading>
    </main>
  );
}

// การ์ดรายการแบบหน้า dashboard/records: รหัสวิชา + ป้ายสถานะ, ชื่อวิชา, ข้อมูล 4 ช่อง, ปุ่มด้านขวา
function RecordCard(): React.JSX.Element {
  return (
    <li className="grid gap-4 bg-white p-5 desk:grid-cols-[1fr_auto] desk:items-center">
      <div>
        <div className="flex items-center gap-2">
          <Bone className="h-4 w-16" />
          <Bone className="h-5 w-24" />
        </div>
        <Bone className="mt-2 h-5 w-48" />
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {["w-20", "w-14", "w-16", "w-24"].map((w) => (
            <div key={w}>
              <Bone className="h-3 w-12" />
              <Bone className={`mt-1.5 h-4 ${w}`} />
            </div>
          ))}
        </div>
      </div>
      <Bone className="h-9 w-full desk:w-40" />
    </li>
  );
}

// แถบตัวกรองชั้น/ห้อง/ช่องค้นหา (RecordFilters)
function FiltersBone(): React.JSX.Element {
  return (
    <div className="grid gap-3 px-6 pb-4 sm:grid-cols-[9rem_9rem_1fr]">
      {[0, 1, 2].map((i) => (
        <Bone key={i} className="h-11.5 w-full" />
      ))}
    </div>
  );
}

// หัวข้อรายการ (+ ช่องกรองสถานะ) แล้วตามด้วยแถบตัวกรอง (ถ้ามี) และการ์ด
export function ListSkeleton(
  { rows = 3, filter = false, filters = false }: { rows?: number; filter?: boolean; filters?: boolean },
): React.JSX.Element {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Bone className="h-6 w-64 max-w-full" />
        {filter && <Bone className="h-11.5 w-52" />}
      </div>
      {filters && (
        <div className="mt-4 bg-white pt-4">
          <FiltersBone />
        </div>
      )}
      <ul className="mt-4 grid gap-3">
        {Array.from({ length: rows }, (_, i) => (
          <RecordCard key={i} />
        ))}
      </ul>
    </div>
  );
}

// กล่องขาวมีหัวข้อ + ช่องกรอก: ฟอร์มและการ์ดตั้งค่าของ admin
export function CardSkeleton({ lines = 3 }: { lines?: number }): React.JSX.Element {
  return (
    <div className="bg-white p-6">
      <Bone className="h-6 w-44" />
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {Array.from({ length: lines }, (_, i) => (
          <Bone key={i} className="h-11.5 w-full" />
        ))}
      </div>
    </div>
  );
}

const CELL_WIDTHS = ["w-24", "w-40", "w-28", "w-16", "w-20"];

// กล่องตาราง: หัวข้อ "... ทั้งหมด (n)" แล้วแถวข้อมูล
export function TableSkeleton({ rows = 6 }: { rows?: number }): React.JSX.Element {
  return (
    <div className="bg-white">
      <Bone className="mx-6 mt-6 mb-4 h-6 w-52" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="border-line flex gap-6 overflow-hidden border-t px-6 py-3.5">
          {CELL_WIDTHS.map((w) => (
            <Bone key={w} className={`h-4 shrink-0 ${w}`} />
          ))}
        </div>
      ))}
    </div>
  );
}

// หน้ารายชื่อของ admin ทั้งหน้า: ฟอร์มเพิ่ม (ถ้ามี), กล่องนำเข้าไฟล์ (ถ้ามี), ตาราง
export function AdminListSkeleton({ form = true, importBox = true }: { form?: boolean; importBox?: boolean }): React.JSX.Element {
  return (
    <div className="grid gap-6">
      {form && <CardSkeleton lines={4} />}
      {importBox && <CardSkeleton lines={1} />}
      <TableSkeleton />
    </div>
  );
}

// หน้าภาพรวมสถิติ: ตัวเลข 4 ช่อง, แถบแยกตามสถานะ, ตารางรายวิชา
export function StatsSkeleton(): React.JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid grid-cols-2 gap-3 wide:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-white p-5">
            <Bone className="h-3 w-20" />
            <Bone className="mt-2 h-8 w-12" />
            <Bone className="mt-2 h-3 w-16" />
          </div>
        ))}
      </div>
      <div className="bg-white p-5">
        <Bone className="h-5 w-52" />
        <div className="mt-4 grid gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-3">
              <Bone className="h-4 w-24" />
              <Bone className="h-2 w-full" />
              <Bone className="ml-auto h-4 w-5" />
            </div>
          ))}
        </div>
      </div>
      <TableSkeleton rows={4} />
    </div>
  );
}

// หน้าส่งออกไฟล์: กล่องหัวข้อ + ปุ่มดาวน์โหลด แล้วตารางตัวอย่าง
export function ExportSkeleton(): React.JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-5">
        <div>
          <Bone className="h-5 w-60 max-w-full" />
          <Bone className="mt-2 h-3 w-72 max-w-full" />
        </div>
        <Bone className="h-9 w-full desk:w-40" />
      </div>
      <div className="bg-white pt-5">
        <FiltersBone />
        <TableSkeleton rows={4} />
      </div>
    </div>
  );
}

// หน้ารายละเอียดรายการเดียว (มอบหมายงานของครู, ภาระงานของนักเรียน): การ์ดสรุป, การ์ดเนื้อหา
// ลิงก์ "กลับหน้าหลัก" เหนือหัวข้อมาจาก <PageSkeleton back>
export function DetailSkeleton(): React.JSX.Element {
  return (
    <div>
      <div className="bg-white p-6">
        <div className="flex items-center gap-2">
          <Bone className="h-4 w-16" />
          <Bone className="h-5 w-24" />
        </div>
        <Bone className="mt-2 h-6 w-48" />
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i}>
              <Bone className="h-3 w-12" />
              <Bone className="mt-1.5 h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-6 bg-white p-6">
        <Bone className="h-4 w-24" />
        <Bone className="mt-3 h-40 w-full" />
        <Bone className="mt-6 h-4 w-20" />
        <Bone className="mt-3 h-11 w-72 max-w-full" />
        <Bone className="mt-6 h-10 w-40" />
      </div>
    </div>
  );
}
