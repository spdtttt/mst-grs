import { Suspense } from "react";
import { OpenPeriodForm } from "@/src/components/admin/open-period-form";
import { bangkokToday, closedMessage, getOpenPeriod } from "@/src/lib/open-period";

// อ่าน DB ตรงๆ ได้: หน้านี้อยู่ใต้ rolePage("admin") ซึ่งส่ง role อื่นออกไปก่อนเรนเดอร์
async function OpenPeriodSection(): Promise<React.JSX.Element> {
  const period = await getOpenPeriod();
  const closed = closedMessage(period, bangkokToday());

  return (
    <div className="space-y-4">
      <p
        role="status"
        className={`px-6 py-4 text-sm ${closed ? "bg-warning-soft text-ink" : "bg-success-soft text-status-green"}`}
      >
        {closed ? `ตอนนี้ระบบปิดสำหรับนักเรียน คุณครู ฝ่ายวัดผล และผู้บริหาร: ${closed}` : "ตอนนี้ระบบเปิดให้ใช้งาน"}
      </p>
      <OpenPeriodForm initial={period} />
    </div>
  );
}

export default function Setting(): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">ตั้งค่าเปิดระบบตามวันที่</p>
        <p className="text-muted mt-1 text-sm">
          นอกช่วงนี้ นักเรียน คุณครู ฝ่ายวัดผล และผู้บริหารจะใช้งานไม่ได้ ส่วนผู้ดูแลระบบใช้งานได้ตลอดเวลา
          (นับตามเวลาประเทศไทย รวมวันแรกและวันสุดท้าย)
        </p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<p className="text-muted text-sm">กำลังโหลด...</p>}>
          <OpenPeriodSection />
        </Suspense>
      </section>
    </main>
  );
}
