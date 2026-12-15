"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { GradeStudents } from "@/src/lib/student-progress";

// สองชุดข้อมูล แดง red-600 (สีเดียวกับผลการเรียนที่ไม่ผ่านในหน้าอื่น) กับเขียว status-green
// ผ่านตัวตรวจ palette ของ dataviz แล้ว (ตาบอดสีแดง-เขียว ΔE 11.7 >= 8, contrast >= 3:1 บนพื้นขาว): แก้สีต้องตรวจใหม่
// ยังแก้ไม่ครบอยู่ติดฐาน: เทียบความสูงข้ามชั้นได้ตรงๆ ซึ่งเป็นตัวเลขที่ฝ่ายวัดผลต้องติดตาม
const SERIES = [
  { key: "todo", label: "ยังแก้ไม่ครบ", color: "var(--color-red-600)", dot: "bg-red-600" },
  { key: "done", label: "แก้ครบแล้ว", color: "var(--color-status-green)", dot: "bg-status-green" },
] as const;

type Row = GradeStudents & { label: string };

function ChartTooltip({ active, payload }: TooltipContentProps): React.JSX.Element | null {
  const row = payload?.[0]?.payload as Row | undefined;
  if (!active || !row) return null;
  return (
    <div className="border-line text-ink border bg-white px-3 py-2 text-xs shadow-card">
      <p className="font-medium">
        {row.label} · {row.todo + row.done} คน
      </p>
      {SERIES.map((s) => (
        <p key={s.key} className="mt-1 flex items-center gap-2">
          <span className={`size-2 rounded-full ${s.dot}`} />
          <span className="text-secondary">{s.label}</span>
          <span className="ml-auto pl-3 tabular-nums">{row[s.key]}</span>
        </p>
      ))}
    </div>
  );
}

// กราฟแท่งซ้อน จำนวนนักเรียนต่อระดับชั้น: แท่งกว้างไม่เกิน 24px, มุมมน 4px เฉพาะปลายบน,
// ขอบสีพื้นหลัง 2px เป็นช่องว่างระหว่างสองส่วนของแท่ง, เส้น grid แนวนอนจางๆ
// ตารางซ่อน (sr-only) ให้โปรแกรมอ่านหน้าจออ่านตัวเลขเดียวกันได้ กราฟเองซ่อนจากโปรแกรมอ่านหน้าจอ
export function StudentsChart({ data }: { data: GradeStudents[] }): React.JSX.Element {
  const rows: Row[] = data.map((d) => ({ ...d, label: d.grade ? `ม.${d.grade}` : "ไม่ระบุชั้น" }));

  return (
    <div>
      <ul className="text-secondary flex flex-wrap gap-4 text-xs" aria-hidden>
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className={`size-2.5 rounded-full ${s.dot}`} />
            {s.label}
          </li>
        ))}
      </ul>
      <div className="mt-3 h-72" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--color-line)" }} tick={{ fill: "var(--color-muted)", fontSize: 12 }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "var(--color-muted)", fontSize: 12 }} />
            <Tooltip content={ChartTooltip} cursor={{ fill: "var(--color-brand-soft)", fillOpacity: 0.6, stroke: "none" }} />
            {SERIES.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                stackId="students"
                fill={s.color}
                stroke="var(--color-surface)"
                strokeWidth={2}
                barSize={24}
                radius={i === SERIES.length - 1 ? [4, 4, 0, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>จำนวนนักเรียนแยกตามระดับชั้น</caption>
        <thead>
          <tr>
            <th scope="col">ระดับชั้น</th>
            {SERIES.map((s) => (
              <th key={s.key} scope="col">{s.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.grade}>
              <th scope="row">{r.label}</th>
              {SERIES.map((s) => (
                <td key={s.key}>{r[s.key]} คน</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
