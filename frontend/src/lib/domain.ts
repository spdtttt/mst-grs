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

// หน้าแรกของแต่ละ role หลังเข้าสู่ระบบ
export const ROLE_HOME: Record<Role, string> = {
    student: "/std",
    teacher: "/teacher",
    academic: "/acdm",
    admin: "/admin",
    manager: "/manager",
};
