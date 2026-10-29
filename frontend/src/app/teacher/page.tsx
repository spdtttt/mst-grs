import { redirect } from "next/navigation";

// หน้าแรกของครูคือคำร้องของนักเรียน: สิทธิ์ตรวจที่ /teacher/records (rolePage)
export default function TeacherHome() {
  redirect("/teacher/records");
}
