"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { inputField } from "@/src/components/admin/prefix-select";

// query ที่สั่ง replace ไปแล้วแต่ URL ยังไม่เปลี่ยน (รอ server ตอบ): ตัวกรองที่ตั้งตามมาต้องต่อจากค่านี้
// ไม่งั้นช่องค้นหาที่หน่วง 300ms จะอ่าน URL เก่าแล้วทับตัวกรองที่เพิ่งเลือก
const pending = { query: null as string | null };

// ตัวกรองของตารางเก็บใน query string ให้ server กรองและแบ่งหน้า
// เปลี่ยนแค่ search params: state ของหน้า (แถวที่เปิดแก้ไข) ไม่ถูกรีเซ็ต
export function useUrlFilter(): { get: (key: string) => string; set: (key: string, value: string) => void; pending: boolean } {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [loading, startTransition] = useTransition();

  // URL เปลี่ยนแล้ว: window.location ถูกต้องอีกครั้ง
  useEffect(() => {
    pending.query = null;
  }, [params]);

  function set(key: string, value: string): void {
    // ย้ายไปหน้าอื่นแล้ว (กดเมนู sidebar ระหว่างช่องค้นหาหน่วงอยู่): ห้ามดึงกลับมาหน้านี้
    if (window.location.pathname !== pathname) return;
    // อ่าน URL ปัจจุบัน ไม่ใช้ params ของตอน render: ช่องค้นหาเรียก set หลังหน่วง 300ms ถ้าใช้ค่าเก่าจะทับตัวกรองที่เลือกระหว่างนั้น
    const next = new URLSearchParams(pending.query ?? window.location.search);
    // ค่าเดิม (พิมพ์แล้วลบทิ้ง, เลือกตัวเลือกเดิม): ไม่ต้องโหลดใหม่และไม่เด้งกลับหน้าแรก
    if ((next.get(key) ?? "") === value) return;
    if (value) next.set(key, value);
    else next.delete(key);
    // เปลี่ยนตัวกรองแล้วกลับไปหน้าแรก
    if (key !== "page") next.delete("page");
    const query = next.toString();
    pending.query = query;
    startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  return { get: (key) => params.get(key) ?? "", set, pending: loading };
}

// ค้นหาตอนหยุดพิมพ์ 300ms ไม่ยิง server ทุกตัวอักษร
export function SearchInput({ label }: { label: string }): React.JSX.Element {
  const { get, set } = useUrlFilter();
  const q = get("q");
  const [value, setValue] = useState(q);
  // แค่เปลี่ยน search params หน้าไม่ถูก remount (bfcacheId เดิม) จึงต้องตามค่าใน URL เอง
  // seen: q ใน URL ที่เห็นล่าสุด, sent: คำค้นที่ช่องนี้ส่งไปล่าสุด
  // q เปลี่ยนเป็นค่าที่ไม่ได้ส่งเอง = เปลี่ยนจากที่อื่น (กดเมนูเดิมใน sidebar, back/forward): เขียนทับช่อง
  // เทียบเฉพาะตอน q เปลี่ยน: ระหว่างรอ server ตอบ q ยังเป็นค่าเก่า ถ้าเทียบทุก render จะลบสิ่งที่กำลังพิมพ์
  const [seen, setSeen] = useState(q);
  const [sent, setSent] = useState(q);
  if (q !== seen) {
    setSeen(q);
    if (q !== sent) {
      setSent(q);
      setValue(q);
    }
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // หน้าถูกซ่อนหรือปิด: ยกเลิกคำค้นที่รออยู่
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <input
      type="search"
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(e) => {
        const v = e.target.value;
        setValue(v);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          setSent(v.trim());
          set("q", v.trim());
        }, 300);
      }}
      className={inputField}
    />
  );
}

const pageButton =
  "cursor-pointer border border-gray-300 px-3 py-1.5 text-sm transition hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-default disabled:opacity-40";

export function Pagination({ page, pages, total, unit }: { page: number; pages: number; total: number; unit: string }): React.JSX.Element {
  const { set, pending } = useUrlFilter();
  return (
    <nav aria-label="แบ่งหน้า" className="text-secondary flex flex-wrap items-center justify-between gap-3 px-6 py-4 text-sm">
      <p aria-live="polite">
        {pending ? "กำลังโหลด..." : `หน้า ${page} จาก ${pages} (${total} ${unit})`}
      </p>
      {pages > 1 && (
        <div className="flex gap-2">
          <button type="button" className={pageButton} disabled={page <= 1 || pending} onClick={() => set("page", String(page - 1))}>
            ก่อนหน้า
          </button>
          <button type="button" className={pageButton} disabled={page >= pages || pending} onClick={() => set("page", String(page + 1))}>
            ถัดไป
          </button>
        </div>
      )}
    </nav>
  );
}
