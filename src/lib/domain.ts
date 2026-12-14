export type Role = "student" | "teacher" | "academic" | "admin" | "manager";

export function isRole(value: unknown): value is Role {
    return (
        value === "student" ||
        value === "teacher" ||
        value === "academic" ||
        value === "admin" ||
        value === "manager"
    );
}

export type Status = "pending" | "requested" | "assigned" | "submitted" | "teacher_approved" | "completed";

// ผลการเรียนใหม่ที่ครูเลือกตอนส่งผล: ใช้ทั้งตัวเลือกบนหน้าจอและ server (submitNewGrade) ให้ตรงกัน
export const NEW_GRADES: string[] = ["0", "ร", "มผ", "มส", "ผ", "1", "1.5", "2", "2.5", "3", "3.5", "4"];

// หน้าแรกของแต่ละ role หลังเข้าสู่ระบบ
export const ROLE_HOME: Record<Role, string> = {
    student: "/std",
    teacher: "/teacher",
    academic: "/acdm",
    admin: "/admin",
    manager: "/manager",
};

// หน้าแรกจริงของแต่ละ role: next.config.ts ใช้ redirect จาก ROLE_HOME มาที่นี่
// Server Action ต้อง redirect มาที่นี่ตรงๆ เพราะ redirect() จาก Server Action ไม่ผ่าน redirects() ใน next.config.ts
export const ROLE_LANDING: Record<Role, string> = {
    student: "/std/dashboard",
    teacher: "/teacher/dashboard",
    academic: "/acdm/waiting-list",
    admin: "/admin/students",
    manager: "/manager/overview",
};

// ข้อความที่ admin ต้องพิมพ์ก่อนล้างนักเรียนทั้งหมด: ใช้ทั้งหน้าจอและ server (deleteAllStudents) ให้ตรงกัน
export const CLEAR_STUDENTS_CONFIRM = "ล้างข้อมูลนักเรียน";
