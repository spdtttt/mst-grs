import { Suspense } from "react";
import type { Status } from "@/src/lib/domain";
import { getAcademicOverview, type ProgressRow } from "@/src/lib/academic-stats";
import { getStudentsByGrade } from "@/src/lib/student-progress";
import { StudentsChart } from "@/src/components/acdm/students-chart";
import { STATUS } from "@/src/components/student/status";
import { Tile, bar, percent } from "@/src/components/teacher/overview";
import { Loading, StatsSkeleton } from "@/src/components/skeleton";

// ลำดับขั้นตอนตามจริง: แถบแยกตามสถานะอ่านจากบนลงล่างเป็นลำดับเดียวกับงาน
const STEPS: Status[] = ["pending", "requested", "assigned", "submitted", "teacher_approved", "completed"];

// ตารางความคืบหน้า (ระดับชั้น / รายวิชา): first = หัวคอลัมน์แรก, cell = เนื้อหาคอลัมน์แรกของแต่ละแถว
// name = ชื่อแถวสำหรับโปรแกรมอ่านหน้าจอ (วิชาเดียวกันต่างภาคเรียนต้องแยกได้)
function ProgressTable<T extends ProgressRow>({
  id, title, first, rows, cell, name,
}: {
  id: string; title: string; first: string; rows: T[]; cell: (r: T) => React.ReactNode; name: (r: T) => string;
}): React.JSX.Element {
  return (
    <section className="bg-white p-5">
      <h2 id={id} className="text-ink font-medium">{title}</h2>
      <div className="mt-4 overflow-x-auto">
        <table aria-labelledby={id} className="w-full min-w-xl text-sm">
          <thead>
            <tr className="text-muted border-line border-b text-left text-xs whitespace-nowrap">
              <th scope="col" className="py-2 pr-3 font-normal">{first}</th>
              <th scope="col" className="py-2 pr-3 text-right font-normal">ทั้งหมด</th>
              <th scope="col" className="py-2 pr-3 text-right font-normal">ยังไม่เสร็จ</th>
              <th scope="col" className="py-2 pr-3 text-right font-normal">แก้ผ่านแล้ว</th>
              <th scope="col" className="w-40 py-2 font-normal">ความคืบหน้า</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-line text-ink border-b last:border-b-0">
                <th scope="row" className="py-3 pr-3 text-left font-normal">{cell(r)}</th>
                <td className="py-3 pr-3 text-right tabular-nums">{r.total}</td>
                <td className="py-3 pr-3 text-right tabular-nums">{r.todo}</td>
                <td className="py-3 pr-3 text-right tabular-nums">{r.done}</td>
                <td className="py-3">
                  <div className="flex items-center gap-2">
                    <progress value={r.done} max={r.total} aria-label={`${name(r)} แก้ผ่านแล้ว ${percent(r.done, r.total)}%`} className={bar} />
                    <span className="text-secondary w-10 text-right text-xs tabular-nums">{percent(r.done, r.total)}%</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// query และเช็คสิทธิ์อยู่ใน getAcademicOverview (academic-stats.ts)
async function Stats(): Promise<React.JSX.Element> {
  // สองฟังก์ชันเช็คสิทธิ์เองทั้งคู่ (getCurrentUser cache ต่อ request: ไม่ query session ซ้ำ)
  const [stats, studentsByGrade] = await Promise.all([getAcademicOverview(), getStudentsByGrade()]);
  if (!stats) return <p className="text-muted bg-white p-6 text-sm">ไม่มีสิทธิ์ดูภาพรวมสถิติ</p>;
  if (stats.total === 0) return <p className="text-muted bg-white p-6 text-sm">ยังไม่มีรายการผลการเรียนคงค้างในระบบ</p>;
  const { total, students, byStatus, byGrade, bySubject } = stats;
  const maxStatus = Math.max(1, ...STEPS.map((s) => byStatus[s]));

  // grid-cols-1 = minmax(0,1fr): ตารางกว้างเลื่อนในกล่องตัวเอง ไม่ดันทั้งหน้าให้กว้างเกินจอมือถือ
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid grid-cols-2 gap-3 wide:grid-cols-4">
        <Tile label="รายการทั้งหมด" value={total} note={`${bySubject.length} รายวิชา`} />
        <Tile label="นักเรียน" value={students} note="คน" />
        <Tile label="รอฝ่ายวัดผลอนุมัติ" value={byStatus.teacher_approved} note="รายการ" />
        <Tile label="แก้ผ่านแล้ว" value={`${percent(byStatus.completed, total)}%`} note={`${byStatus.completed} จาก ${total} รายการ`} />
      </div>

      <section className="bg-white p-5">
        <h2 className="text-ink font-medium">จำนวนนักเรียนแยกตามระดับชั้น</h2>
        <p className="text-muted mt-1 text-xs">นับตามห้องล่าสุดของนักเรียน แก้ครบแล้ว = ทุกรายการได้รับการอนุมัติแล้ว</p>
        <div className="mt-4">
          <StudentsChart data={studentsByGrade} />
        </div>
      </section>

      <section className="bg-white p-5">
        <h2 className="text-ink font-medium">จำนวนรายการแยกตามสถานะ</h2>
        <ul className="mt-4 grid gap-3">
          {STEPS.map((s) => (
            <li key={s} className="grid grid-cols-[8.5rem_1fr_3rem] items-center gap-3 text-sm">
              <span className="text-ink">{STATUS[s].label}</span>
              <progress value={byStatus[s]} max={maxStatus} aria-label={`${STATUS[s].label} ${byStatus[s]} รายการ`} className={bar} />
              <span className="text-ink text-right tabular-nums">{byStatus[s]}</span>
            </li>
          ))}
        </ul>
      </section>

      <ProgressTable id="grade-progress" title="ความคืบหน้าแยกตามระดับชั้น" first="ระดับชั้น" rows={byGrade} cell={(r) => r.label} name={(r) => r.label} />

      <ProgressTable
        id="subject-progress"
        title="ความคืบหน้าแยกตามรายวิชา"
        first="รายวิชา"
        rows={bySubject}
        name={(r) => `${r.code} ${r.label} ภาคเรียน ${r.semester}/${r.year}`}
        cell={(r) => (
          <>
            <span className="text-secondary font-mono">{r.code}</span> {r.label}{" "}
            <span className="text-muted text-xs whitespace-nowrap">
              ({r.semester}/{r.year})
            </span>
          </>
        )}
      />
    </div>
  );
}

export function Overview(): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">ภาพรวมสถิติ</p>
      </header>
      <section className="mt-6">
        <Suspense fallback={<Loading><StatsSkeleton /></Loading>}>
          <Stats />
        </Suspense>
      </section>
    </main>
  );
}
