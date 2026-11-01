import { redirect } from "next/navigation";

// หน้าแรกของครูคือคำร้องของนักเรียน: สิทธิ์ตรวจที่ /teacher/dashboard (rolePage)
export default function TeacherHome() {
  redirect("/teacher/dashboard");
}
