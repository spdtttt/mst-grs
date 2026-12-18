@AGENTS.md

# MST GRS

ระบบแก้ไขผลการเรียนคงค้าง โรงเรียนเมืองสุราษฎร์ธานี: Next.js 16.5 (App Router, React 19, Tailwind 4) + Prisma 7 + PostgreSQL บน Supabase
UI และคอมเมนต์ในโค้ดเป็นภาษาไทย

## Tech Stack

- Frontend: Next.js 16.5 (App Router, React 19, Tailwind 4), TypeScript
- Backend: Prisma 7 with Next.js
- Database: PostgreSQL on Supabase
- Testing: Vitest, React Testing Library
- Deployment: Vercel (Next.js)

## Commands

```bash
npm run dev            # dev server
npm run build          # production build (ใช้ตรวจว่าไม่มี error ก่อน commit)
npm run lint           # eslint
npx tsc --noEmit       # type check (ต้องมี .next/types: รัน build หรือ dev ก่อนถ้าลบ .next)
npx prisma generate    # สร้าง client ใหม่หลังแก้ schema (postinstall รันให้เองตอน npm install)
npx prisma migrate dev # สร้างและรัน migration
npx prisma migrate status  # เช็คการเชื่อมต่อ DIRECT_URL (อย่าใช้ db execute --stdin: ค้างรอ input)
```

ไม่มี test suite

## Structure

- `src/app/<role>/...`: route ของแต่ละ role (`std`, `teacher`, `acdm`, `admin`, `manager`) แต่ละ page เป็นแค่ wrapper
- `src/components/<role>/...`: เนื้อหาของหน้าจริง รับ `{ user }` เป็น prop
- `src/lib/domain.ts`: `Role`, `Status`, `ROLE_HOME` (หน้าแรกของแต่ละ role)
- `src/lib/auth/`: `session.ts` (`User`, `getCurrentUser()`, cookie session), `sign-in.ts`, `teacher-register.ts`
- `src/lib/accounts/`: นำเข้าบัญชีจากไฟล์ (`import.ts` รับ request, `parse-rows.ts` ตรวจและแปลงแถว)
- `src/lib/crypto/`: `password.ts` (scrypt), `citizen-id.ts` (hash/เข้ารหัสเลขบัตรประชาชน)
- `src/lib/prisma.ts`: `prisma` client ตัวเดียวของทั้งแอป
- Import ใช้ alias `@/src/...` (`@/*` ชี้ root ไม่ใช่ `src`)

## Conventions

- หน้าใหม่ของ role: `export default rolePage("teacher", Component)` ใน `page.tsx` และ `layout.tsx` re-export `@/src/components/role-layout` (guard สิทธิ์ + sidebar อยู่ในนี้แล้ว)
- เมนู sidebar เพิ่มที่ `MENUS` ใน `src/components/side-nav-bar.tsx`
- ช่วงวันที่เปิดระบบ (`/admin/setting`, `src/lib/open-period.ts`): `rolePage` ตรวจให้ทุกหน้า แต่ role อื่นที่ไม่ใช่ admin login ได้แม้ระบบปิด จึงต้องเรียก `checkSystemOpen(user.role)` ใน Server Action / Route Handler ที่แก้ผลการเรียนด้วยทุกครั้ง
- เก็บถาวรอัตโนมัติ: Vercel Schedules `archive-completed-grades` (`vercel.json`) เรียก `src/app/api/archive-grades/route.ts` ทุกวัน 00:30 น. เวลาไทย -> `runGradeArchive` (`src/lib/grade-archive.ts`) เอาแถว `completed` ขึ้น Google Drive แล้วลบ ต้องมี env `GOOGLE_*` 4 ตัว (ตั้งด้วย `scripts/google-drive-setup.mjs`); เพิ่มคอลัมน์ใน `grade_records` แล้วต้องเพิ่มใน `buildArchiveXlsx` ด้วย
- บันทึกการกระทำ: ฟังก์ชันที่แก้ข้อมูล (หรือเปิดดูเลขบัตร) เรียก `audit(action, targetId, detail)` จาก `src/lib/audit.ts` หลังทำสำเร็จ ลงตาราง `audit_logs` (เขียนอย่างเดียว: trigger ห้าม UPDATE/DELETE) ชื่อ action ใหม่เพิ่มใน `AuditAction` ก่อน, detail ห้ามมีเลขบัตร/รหัสผ่าน
- `cacheComponents` เปิดอยู่: อะไรที่อ่าน cookies/database ตอนเรนเดอร์ต้องอยู่ใต้ `<Suspense>` (ดู `rolePage`, `RoleLayout`)
- Redirect คงที่ใส่ใน `redirects()` ของ `next.config.ts` อย่าเรียก `redirect()` ใน page ที่ไม่มีเงื่อนไข: `partialPrefetching` จะ error "Could not validate `instant`"
- สีและฟอนต์ใช้ token ใน `@theme` ของ `src/app/globals.css` (`bg-brand`, `bg-sidebar` ...) แทนค่าสีตรงๆ ฟอนต์ตั้งที่ `--font-sans` ทั้งเว็บแล้ว ไม่ต้องใส่ class ฟอนต์
- รูปใน `public/` ใช้ `import` แล้วส่งให้ `next/image` ห้าม `require()` (eslint `no-require-imports`)
- จุดที่ทำไว้ชั่วคราวมีคอมเมนต์ `shortcut:` กำกับ
- ใช้ `const` แทนที่จะเป็น `let` และห้ามใช้ `var`
- ทุกฟังก์ชันต้องระบุประเภทข้อมูลที่ส่งคืนใน TypeScript อย่างชัดเจน
- ใช้ named exports แทน default exports
- ควรใช้ `async/await` แทนที่ `.then()`
- ห้ามใช้ Inline styles ให้ใช้ Tailwind classes เท่านั้น

## Rules (Do Not Break These)

- Do NOT modify the auth middleware without being explicitly asked.
- Do NOT add new npm packages without listing them and asking first.
- Do NOT refactor code outside the scope of the current task.
- Do NOT remove existing comments.

## Database (Supabase + Prisma)

- `DATABASE_URL`: pooled, Supavisor transaction mode port 6543 + `?pgbouncer=true` ใช้ตอนแอปรัน (`src/lib/prisma.ts`)
- `DIRECT_URL`: port 5432 ใช้กับ Prisma CLI (`prisma.config.ts`) เพราะ migration รันผ่าน transaction pooler ไม่ได้
- ค่าจริงอยู่ใน `.env` (gitignored) ดูรูปแบบใน `.env.example` ห้าม print หรือ commit connection string
- Client generate ไปที่ `src/generated/prisma` (gitignored) import จาก `@/src/generated/prisma/client`
- Prisma ต่อด้วย role `postgres` ซึ่งข้าม RLS: ต้องเช็คสิทธิ์ (role, เจ้าของข้อมูล) ในโค้ดฝั่ง server เองทุกครั้ง
- Pin Prisma ไว้ที่ 7.x: tag `latest` บน npm เป็น 8.0 RC

## Current state

- Backend เก่า (Express + PostgreSQL) ถูกลบแล้ว ยังไม่มี model ใน `prisma/schema.prisma`
- Auth ยังไม่มี: `getCurrentUser()` คืน `null` เสมอ ทุกหน้า role จึง redirect ไป `/login` และปุ่ม submit ของ login/register แค่แสดงข้อความว่ายังไม่พร้อม
