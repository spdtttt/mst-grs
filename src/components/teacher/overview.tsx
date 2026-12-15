import { Suspense } from "react";
import type { User } from "@/src/lib/auth/session";
import type { Status } from "@/src/lib/domain";
import { prisma } from "@/src/lib/prisma";
import { STATUS } from "@/src/components/student/status";
import { Loading, StatsSkeleton } from "@/src/components/skeleton";

// ลำดับขั้นตอนตามจริง: แถบแยกตามสถานะอ่านจากบนลงล่างเป็นลำดับเดียวกับงาน
const STEPS: Status[] = ["pending", "requested", "assigned", "submitted", "teacher_approved", "completed"];
const TEACHER_TODO: Status[] = ["requested", "submitted"];

// แถบสีเดียว (ปริมาณ) ด้วย <progress>: ไม่ต้องใช้ inline style และโปรแกรมอ่านหน้าจออ่านค่าได้
// Tile, bar, percent ใช้ร่วมกับหน้าภาพรวมของฝ่ายวัดผล (acdm/overview.tsx)
export const bar =
  "h-2 w-full appearance-none overflow-hidden bg-line [&::-webkit-progress-bar]:bg-line " +
  "[&::-webkit-progress-value]:bg-brand [&::-moz-progress-bar]:bg-brand";

type SubjectRow = { key: string; code: string; name: string; year: string; semester: string; total: number; todo: number; done: number };

// ปัดลง: 199 จาก 200 ต้องไม่ขึ้น 100% ทั้งที่ยังเหลืองาน
export function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.floor((part / whole) * 100);
}

export function Tile({ label, value, note }: { label: string; value: number | string; note?: string }): React.JSX.Element {
  return (
    <div className="bg-white p-5">
      <p className="text-muted text-xs">{label}</p>
      <p className="text-ink mt-1 text-3xl font-semibold">{value}</p>
      {note && <p className="text-secondary mt-1 text-xs">{note}</p>}
    </div>
  );
}

// อ่าน DB ตรงๆ ได้: อยู่ใต้ rolePage("teacher") และกรองด้วย id ของบัญชีใน session เท่านั้น (ไม่รับจาก URL)
// นับจากแถวที่ยังอยู่ในระบบ: รายการ completed ถูกย้ายขึ้น Google Drive แล้วลบตอนปิดระบบ ตัวเลขจึงเป็นของรอบที่เปิดอยู่
async function Stats({ accountId }: { accountId: string }): Promise<React.JSX.Element> {
  const where = { teacherIds: { has: accountId } };
  const [groups, students] = await Promise.all([
    // groupBy: ได้แถวละวิชา-ภาคเรียน-สถานะ ไม่ต้องดึงทุกแถวมานับเอง
    prisma.gradeRecord.groupBy({
      by: ["subjectCode", "subjectName", "year", "semester", "process"],
      where,
      _count: { _all: true },
    }),
    prisma.gradeRecord.groupBy({ by: ["studentCode"], where }),
  ]);

  const byStatus = new Map<Status, number>();
  const subjects = new Map<string, SubjectRow>();
  for (const g of groups) {
    const n = g._count._all;
    byStatus.set(g.process, (byStatus.get(g.process) ?? 0) + n);
    const key = `${g.subjectCode}|${g.year}|${g.semester}`;
    const row = subjects.get(key) ?? {
      key, code: g.subjectCode, name: g.subjectName, year: g.year, semester: g.semester, total: 0, todo: 0, done: 0,
    };
    row.total += n;
    if (TEACHER_TODO.includes(g.process)) row.todo += n;
    if (g.process === "completed") row.done += n;
    subjects.set(key, row);
  }
  const count = (s: Status): number => byStatus.get(s) ?? 0;
  const total = STEPS.reduce((sum, s) => sum + count(s), 0);
  // ภาคเรียนล่าสุดขึ้นก่อน เหมือนหน้าแดชบอร์ด
  const subjectRows = [...subjects.values()].sort(
    (a, b) => b.year.localeCompare(a.year) || b.semester.localeCompare(a.semester) || a.code.localeCompare(b.code),
  );
  const maxStatus = Math.max(1, ...STEPS.map(count));

  if (total === 0) return <p className="text-muted bg-white p-6 text-sm">ยังไม่มีรายการผลการเรียนคงค้างของคุณครู</p>;

  // grid-cols-1 = minmax(0,1fr): ตารางกว้างเลื่อนในกล่องตัวเอง ไม่ดันทั้งหน้าให้กว้างเกินจอมือถือ
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid grid-cols-2 gap-3 wide:grid-cols-4">
        <Tile label="รายการทั้งหมด" value={total} note={`${subjectRows.length} รายวิชา`} />
        <Tile label="นักเรียน" value={students.length} note="คน" />
        <Tile label="รอคุณครูดำเนินการ" value={count("requested") + count("submitted")} note="มอบหมายงาน / ส่งผล" />
        <Tile label="แก้ผ่านแล้ว" value={`${percent(count("completed"), total)}%`} note={`${count("completed")} จาก ${total} รายการ`} />
      </div>

      <section className="bg-white p-5">
        <h2 className="text-ink font-medium">จำนวนรายการแยกตามสถานะ</h2>
        <ul className="mt-4 grid gap-3">
          {STEPS.map((s) => (
            <li key={s} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-3 text-sm">
              <span className="text-ink">{STATUS[s].label}</span>
              <progress value={count(s)} max={maxStatus} aria-label={`${STATUS[s].label} ${count(s)} รายการ`} className={bar} />
              <span className="text-ink text-right tabular-nums">{count(s)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-white p-5">
        <h2 id="subject-progress" className="text-ink font-medium">ความคืบหน้าแยกตามรายวิชา</h2>
        <div className="mt-4 overflow-x-auto">
          <table aria-labelledby="subject-progress" className="w-full min-w-xl text-sm">
            <thead>
              <tr className="text-muted border-line border-b text-left text-xs whitespace-nowrap">
                <th scope="col" className="py-2 pr-3 font-normal">รายวิชา</th>
                <th scope="col" className="py-2 pr-3 font-normal">ภาคเรียน</th>
                <th scope="col" className="py-2 pr-3 text-right font-normal">ทั้งหมด</th>
                <th scope="col" className="py-2 pr-3 text-right font-normal">รอคุณครูดำเนินการ</th>
                <th scope="col" className="py-2 pr-3 text-right font-normal">แก้ผ่านแล้ว</th>
                <th scope="col" className="w-40 py-2 font-normal">ความคืบหน้า</th>
              </tr>
            </thead>
            <tbody>
              {subjectRows.map((r) => (
                <tr key={r.key} className="border-line text-ink border-b last:border-b-0">
                  <td className="py-3 pr-3">
                    <span className="text-secondary font-mono">{r.code}</span> {r.name}
                  </td>
                  <td className="py-3 pr-3">
                    {r.semester}/{r.year}
                  </td>
                  <td className="py-3 pr-3 text-right tabular-nums">{r.total}</td>
                  <td className="py-3 pr-3 text-right tabular-nums">{r.todo}</td>
                  <td className="py-3 pr-3 text-right tabular-nums">{r.done}</td>
                  <td className="py-3">
                    <div className="flex items-center gap-2">
                      <progress value={r.done} max={r.total} aria-label={`${r.code} แก้ผ่านแล้ว ${percent(r.done, r.total)}%`} className={bar} />
                      <span className="text-secondary w-10 text-right text-xs tabular-nums">{percent(r.done, r.total)}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function Overview({ user }: { user: User }): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">ภาพรวมสถิติ</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><StatsSkeleton /></Loading>}>
          <Stats accountId={user.id} />
        </Suspense>
      </section>
    </main>
  );
}
