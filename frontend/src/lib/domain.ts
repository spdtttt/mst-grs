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