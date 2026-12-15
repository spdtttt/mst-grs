import { handleSchedule } from "@vercel/schedules";
import { runGradeArchive } from "@/src/lib/grade-archive";
import { deleteOldNotifications } from "@/src/lib/notifications";

// เรียกโดย Vercel Schedules เท่านั้น (schedule "archive-completed-grades" ใน vercel.json, ทุกวัน 00:30 น. เวลาไทย)
// trigger schedule/v1beta ทำให้ function นี้ไม่มี URL สาธารณะบน Vercel, handleSchedule ตอบ 400 กับ request ที่ไม่ใช่รอบของ scheduler
// งานทำซ้ำได้ปลอดภัย (idempotent): ถูกเรียกซ้ำก็ไม่เก็บถาวรซ้ำ
export const maxDuration = 120;

export const POST = handleSchedule(async (metadata): Promise<void> => {
  console.log(`[archive-grades] ${metadata.executionId}: ${await runGradeArchive()}`);
  // รอบเดียวกันทุกวัน: ล้างการแจ้งเตือนที่เก่ากว่า 90 วัน
  console.log(`[archive-grades] ${metadata.executionId}: ลบการแจ้งเตือนเก่า ${await deleteOldNotifications()} รายการ`);
});
