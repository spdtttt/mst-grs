import { Suspense } from "react";
import { OpenPeriodForm } from "@/src/components/admin/open-period-form";
import { bangkokToday, closedMessage, formatThaiDate, getOpenPeriod } from "@/src/lib/open-period";
import { prisma } from "@/src/lib/prisma";
import { Loading, CardSkeleton } from "@/src/components/skeleton";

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

const runTime = new Intl.DateTimeFormat("th-TH", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Bangkok" });

// ผลของงานเก็บถาวรอัตโนมัติ (src/lib/grade-archive.ts): รอบที่สำเร็จล่าสุด + รอบ error ล่าสุดถ้าเกิดทีหลัง
async function ArchiveSection(): Promise<React.JSX.Element> {
  const select = { createdAt: true, closeDate: true, rowCount: true, driveFileUrl: true, error: true } as const;
  const [lastSuccess, lastFailure] = await Promise.all([
    prisma.gradeArchive.findFirst({ where: { success: true }, orderBy: { createdAt: "desc" }, select }),
    prisma.gradeArchive.findFirst({ where: { success: false }, orderBy: { createdAt: "desc" }, select }),
  ]);
  const failure = lastFailure && (!lastSuccess || lastFailure.createdAt > lastSuccess.createdAt) ? lastFailure : null;
  // ลิงก์มาจาก Google Drive ตอนอัปโหลด: เช็คโดเมนก่อนใส่ใน href กันค่าแปลกปลอม (เช่น javascript:)
  const fileUrl = lastSuccess?.driveFileUrl?.startsWith("https://drive.google.com/") ? lastSuccess.driveFileUrl : null;

  return (
    <div className="space-y-4 bg-white p-6">
      <div>
        <h2 className="text-lg font-medium text-ink">เก็บถาวรอัตโนมัติ</h2>
        <p className="text-muted mt-1 text-sm">
          ทุกวันเวลา 00:30 น. ถ้าเลยวันสุดท้ายของช่วงเปิดระบบแล้ว ระบบจะนำรายการที่เรียบร้อยแล้วไปเก็บเป็นไฟล์ .xlsx บน Google Drive
          แล้วลบออกจากระบบ (ช่วงเปิดระบบละครั้ง)
        </p>
      </div>

      {failure && (
        <div role="alert" className="bg-red-50 px-4 py-3 text-sm text-red-700">
          <p className="font-medium">รอบล่าสุดไม่สำเร็จ ({runTime.format(failure.createdAt)}) ยังไม่มีรายการไหนถูกลบ ระบบจะลองใหม่เองในรอบถัดไป</p>
          <p className="mt-1 break-words">{failure.error}</p>
        </div>
      )}

      {lastSuccess ? (
        <p className="text-sm text-ink">
          เก็บถาวรล่าสุดเมื่อ {runTime.format(lastSuccess.createdAt)}
          {lastSuccess.closeDate && ` (ช่วงที่ปิดวันที่ ${formatThaiDate(lastSuccess.closeDate.toISOString().slice(0, 10))})`}:{" "}
          {lastSuccess.rowCount === 0 ? "ไม่มีรายการที่เรียบร้อยแล้ว ไม่ได้สร้างไฟล์" : `${lastSuccess.rowCount} รายการ`}
          {fileUrl && (
            <>
              {" "}
              <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="text-brand font-medium hover:underline">
                เปิดไฟล์บน Google Drive
              </a>
            </>
          )}
        </p>
      ) : (
        !failure && <p className="text-muted text-sm">ยังไม่เคยเก็บถาวร</p>
      )}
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
        <Suspense fallback={<Loading><CardSkeleton lines={2} /></Loading>}>
          <OpenPeriodSection />
        </Suspense>
      </section>
      <section className="mt-6">
        <Suspense fallback={<Loading><CardSkeleton lines={1} /></Loading>}>
          <ArchiveSection />
        </Suspense>
      </section>
    </main>
  );
}
