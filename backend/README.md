# Backend

## โครงสร้าง

```
src/
├── index.ts        เริ่ม server และปิดอย่างปลอดภัยเมื่อได้ SIGTERM/SIGINT
├── app.ts          สร้าง express app, ต่อ router ของทุก module, 404, error handler
├── config.ts       อ่านและตรวจ env ทั้งหมด (ที่อื่นห้ามอ่าน process.env ตรง ๆ)
├── shared/         โค้ดที่ทุก module ใช้ร่วมกัน
│   ├── db.ts       pool, withTransaction
│   └── errors.ts   HttpError, errorHandler
└── modules/        1 folder = 1 เรื่องของระบบ
    └── <module>/
        ├── <module>.routes.ts    รับ request, ตรวจข้อมูลด้วย zod, ส่ง response
        ├── <module>.service.ts   business logic, สิทธิ์, throw HttpError
        └── <module>.repo.ts      SQL ล้วน ๆ
```

## ทิศทางของโค้ด

```
routes  →  service  →  repo  →  database
```

- เรียกได้ทางเดียวเท่านั้น: repo ไม่รู้จัก express, routes ไม่เขียน SQL
- module อื่นใช้ข้อมูลของกันผ่าน **service** เท่านั้น ห้าม import repo ของ module อื่น
- ข้อมูลไม่ถูกต้อง: `schema.parse(req.body)` ใน routes แล้ว errorHandler ตอบ 400 ให้เอง
- ไม่พบ / ไม่มีสิทธิ์: `throw new HttpError(404, '...')` ใน service
- หลายคำสั่งต้องสำเร็จพร้อมกัน: service เรียก `withTransaction` แล้วส่ง `client` ให้ repo
  (ฟังก์ชันใน repo รับ `db: pg.Pool | pg.PoolClient = pool` เป็นพารามิเตอร์สุดท้าย)
- module เล็ก ๆ ที่ไม่มี logic (เช่น `health`) มีแค่ไฟล์ routes ได้ ค่อยแยกไฟล์เมื่อเริ่มมี logic

## เพิ่ม module ใหม่

1. สร้าง `src/modules/<module>/` ตามโครงด้านบน
2. export `<module>Router` จาก `<module>.routes.ts`
3. ต่อใน `app.ts`: `app.use('/api/<module>', <module>Router)`

## module ที่วางไว้ (ตามตารางใน `db/schema.sql`)

| module          | ตาราง |
|-----------------|-------|
| `auth`          | login_attempts, login_role_sessions, staff_auth_resets, profile_identities |
| `profiles`      | profiles, profile_roles, teacher_registration_claims |
| `grades`        | grade_records, grade_record_history, grade_corrections, grade_reset_history, admin_deleted_grade_records |
| `assignments`   | grade_assignments, assignment_files |
| `schedule`      | site_schedule, school_period_closures |
| `imports`       | student_import_runs |
| `notifications` | push_subscriptions |
| `audit`         | audit_log |
