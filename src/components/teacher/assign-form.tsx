"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Swal from "sweetalert2";
import { MdAttachFile, MdClose, MdUploadFile } from "react-icons/md";
import { FILE_ACCEPT, MAX_FILES, MAX_FILE_SIZE, fileSize, fileType } from "@/src/lib/attachments";
import { inputField, labelClass } from "@/src/components/admin/prefix-select";
import { BUTTON, buttonBase } from "@/src/components/student/status";
import { prepareUploadsAction, saveAssignmentAction } from "@/src/app/teacher/assign/[id]/actions";

type ExistingFile = { id: string; name: string; size: number };

const fileRow = "border-line text-ink flex items-center gap-2 border px-3 py-2 text-sm";
const removeButton =
  "text-secondary ml-auto shrink-0 cursor-pointer p-1 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed";

// ปุ่มท้ายฟอร์ม: กว้างตามข้อความ (อย่างน้อยเท่า buttonBase) ไม่ให้ "บันทึกและมอบหมายงานเพิ่ม" ตัดสองบรรทัด
const formAction =
  "inline-flex w-full items-center justify-center whitespace-nowrap px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand desk:w-auto desk:min-w-40";

function errorAlert(text: string): Promise<unknown> {
  return Swal.fire({ icon: "error", title: "ทำรายการไม่สำเร็จ", text, confirmButtonColor: "var(--color-brand)" });
}

// ฟอร์มมอบหมายงาน: อัปโหลดไฟล์ใหม่ตรงไป R2 ด้วยลิงก์จาก server ก่อน แล้วค่อยบันทึกงาน (server เช็คซ้ำทุกอย่าง)
// initial: งานเดิม (มอบหมายงานเพิ่ม / แก้ไขงาน) หรือค่าว่าง (มอบหมายครั้งแรก)
// edit: แก้งานที่มอบหมายไว้ (สถานะยังเป็น assigned) เปลี่ยนแค่ข้อความ ฟอร์มและการบันทึกเหมือนเดิม
// initial.version: updatedAt ของงานตอนเปิดฟอร์ม ส่งกลับตอนบันทึก (แก้ไขงาน: มีคนบันทึกไปก่อน = บันทึกไม่ได้)
// back: หน้าหลักพร้อมตัวกรองเดิม ไปหลังบันทึกหรือยกเลิก
export function AssignForm({
  recordId, back, again, edit, initial,
}: {
  recordId: string; back: string; again: boolean; edit: boolean;
  initial: { details: string; dueAt: string; files: ExistingFile[]; version: string };
}): React.JSX.Element {
  const router = useRouter();
  // สถานะตอนเปิดฟอร์ม: server บันทึกเฉพาะเมื่อยังเป็นสถานะนี้ (ระหว่างนี้มีคนทำขั้นอื่นไปแล้ว = บันทึกไม่ได้)
  const from = again ? "submitted" : edit ? "assigned" : "requested";
  const [details, setDetails] = useState(initial.details);
  const [dueAt, setDueAt] = useState(initial.dueAt);
  const [kept, setKept] = useState(initial.files);
  const [picked, setPicked] = useState<File[]>([]);
  // ข้อความความคืบหน้า: ไม่ใช่ null = กำลังส่ง (ปิดปุ่มทั้งหมด)
  const [progress, setProgress] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = progress !== null;

  function addFiles(list: FileList | null): void {
    const files = [...(list ?? [])];
    if (fileInput.current) fileInput.current.value = ""; // เลือกไฟล์เดิมซ้ำได้หลังลบออก
    const rejected = files.filter((f) => !fileType(f.name) || f.size > MAX_FILE_SIZE);
    const ok = files.filter((f) => !rejected.includes(f) && !picked.some((p) => p.name === f.name && p.size === f.size));
    const room = MAX_FILES - kept.length - picked.length;
    setPicked([...picked, ...ok.slice(0, Math.max(0, room))]);
    const problems = [
      ...rejected.map((f) => `${f.name}: ${fileType(f.name) ? "ใหญ่เกิน 10 MB" : "ไม่รับไฟล์ชนิดนี้"}`),
      ...(ok.length > room ? [`แนบได้ไม่เกิน ${MAX_FILES} ไฟล์`] : []),
    ];
    if (problems.length > 0) {
      void Swal.fire({ icon: "warning", title: "เพิ่มไฟล์บางไฟล์ไม่ได้", text: problems.join("\n"), confirmButtonColor: "var(--color-brand)" });
    }
  }

  // อัปโหลดไฟล์ที่เลือกไว้ทีละไฟล์ คืนข้อมูลสำหรับบันทึก (throw ถ้าไม่สำเร็จ)
  // ขอลิงก์ทีละไฟล์ก่อนอัปโหลดไฟล์นั้น: ไฟล์ท้ายๆ บนเน็ตช้าไม่ต้องรอจนลิงก์ (อายุ 10 นาที) หมดอายุ
  async function upload(): Promise<{ key: string; name: string; size: number }[]> {
    const uploaded: { key: string; name: string; size: number }[] = [];
    for (const [i, file] of picked.entries()) {
      setProgress(`กำลังอัปโหลดไฟล์ ${i + 1}/${picked.length}...`);
      const prep = await prepareUploadsAction(recordId, [{ name: file.name, size: file.size }], from);
      if (!prep.ok) throw new Error(prep.message);
      const [t] = prep.tickets;
      const res = await fetch(t.url, { method: "PUT", body: file, headers: { "content-type": t.type } });
      if (!res.ok) throw new Error(`อัปโหลด ${file.name} ไม่สำเร็จ กรุณาลองใหม่`);
      uploaded.push({ key: t.key, name: file.name, size: file.size });
    }
    return uploaded;
  }

  async function submit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (new Date(`${dueAt}:00+07:00`).getTime() <= Date.now()) {
      await errorAlert("กำหนดส่งต้องเป็นเวลาในอนาคต");
      return;
    }
    const { isConfirmed } = await Swal.fire({
      icon: "question",
      title: again ? "มอบหมายงานเพิ่ม?" : edit ? "บันทึกการแก้ไขงาน?" : "มอบหมายงาน?",
      text: again ? "นักเรียนจะต้องส่งงานใหม่" : edit ? "นักเรียนจะเห็นงานที่แก้ไขทันที" : "นักเรียนจะเห็นงานนี้ทันที",
      showCancelButton: true,
      confirmButtonText: edit ? "ยืนยันบันทึก" : "ยืนยันมอบหมายงาน",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "var(--color-brand)",
      reverseButtons: true,
    });
    if (!isConfirmed) return;
    try {
      const newFiles = await upload();
      setProgress("กำลังบันทึก...");
      const saved = await saveAssignmentAction(recordId, { details, dueAt, keepFileIds: kept.map((f) => f.id), newFiles, from, version: initial.version });
      if (!saved.ok) throw new Error(saved.message);
      await Swal.fire({ icon: "success", title: edit ? "บันทึกการแก้ไขงานแล้ว" : saved.message, timer: 1500, showConfirmButton: false });
      router.push(back);
    } catch (err) {
      await errorAlert(err instanceof Error ? err.message : "เกิดข้อผิดพลาด กรุณาลองใหม่");
    } finally {
      setProgress(null);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <div>
        <label htmlFor="assign-details" className={labelClass}>
          รายละเอียดงาน
        </label>
        <textarea
          id="assign-details"
          required
          maxLength={5000}
          rows={8}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          disabled={busy}
          placeholder="เช่น ทำแบบฝึกหัดในไฟล์แนบให้ครบทุกข้อ แล้วส่งเป็นไฟล์ PDF"
          className={`${inputField} resize-y`}
        />
      </div>

      <div className="sm:w-72">
        <label htmlFor="assign-due" className={labelClass}>
          กำหนดส่ง
        </label>
        <input
          id="assign-due"
          type="datetime-local"
          required
          value={dueAt}
          onChange={(e) => setDueAt(e.target.value)}
          disabled={busy}
          className={inputField}
        />
      </div>

      <div>
        <p className={labelClass} id="assign-files-label">
          ไฟล์แนบ <span className="text-muted">(ไม่บังคับ)</span>
        </p>
        <ul aria-labelledby="assign-files-label" className="grid gap-2">
          {kept.map((f) => (
            <li key={f.id} className={fileRow}>
              <MdAttachFile className="text-secondary size-4 shrink-0" />
              <a href={`/api/assignment-files/${f.id}`} className="hover:text-brand truncate underline-offset-2 hover:underline">
                {f.name}
              </a>
              <span className="text-muted shrink-0 text-xs">({fileSize(f.size)})</span>
              <button
                type="button"
                aria-label={`เอา ${f.name} ออก`}
                disabled={busy}
                onClick={() => setKept(kept.filter((k) => k.id !== f.id))}
                className={removeButton}
              >
                <MdClose className="size-4" />
              </button>
            </li>
          ))}
          {picked.map((f) => (
            <li key={`${f.name}-${f.size}`} className={fileRow}>
              <MdAttachFile className="text-secondary size-4 shrink-0" />
              <span className="truncate">{f.name}</span>
              <span className="text-muted shrink-0 text-xs">({fileSize(f.size)}, ยังไม่อัปโหลด)</span>
              <button
                type="button"
                aria-label={`เอา ${f.name} ออก`}
                disabled={busy}
                onClick={() => setPicked(picked.filter((p) => p !== f))}
                className={removeButton}
              >
                <MdClose className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        <input
          ref={fileInput}
          id="assign-files"
          type="file"
          multiple
          accept={FILE_ACCEPT}
          onChange={(e) => addFiles(e.target.files)}
          className="sr-only"
          tabIndex={-1}
        />
        <button
          type="button"
          disabled={busy || kept.length + picked.length >= MAX_FILES}
          onClick={() => fileInput.current?.click()}
          className={`${buttonBase} ${BUTTON.detail} mt-2 inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50`}
        >
          <MdUploadFile className="size-4" /> เลือกไฟล์
        </button>
        <p className="text-muted mt-2 text-xs">
          PDF, Word, Excel, PowerPoint, รูป (JPG, PNG) หรือ ZIP ไม่เกิน 10 MB ต่อไฟล์ สูงสุด {MAX_FILES} ไฟล์
        </p>
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 desk:flex-row desk:justify-end">
        <Link href={back} className={`${formAction} ${BUTTON.detail}`}>
          ยกเลิก
        </Link>
        <button type="submit" disabled={busy} aria-busy={busy} className={`${formAction} ${BUTTON.primary} disabled:cursor-not-allowed disabled:opacity-60`}>
          {progress ?? (again ? "บันทึกและมอบหมายงานเพิ่ม" : edit ? "บันทึกการแก้ไข" : "มอบหมายงาน")}
        </button>
      </div>
    </form>
  );
}
