import { Suspense } from "react";
import { redirect } from "next/navigation";
import Login from "@/src/components/login";
import { getCurrentUser } from "@/src/lib/auth";

// เข้าสู่ระบบค้างไว้ (session ยังไม่เกิน 7 วัน) ไม่ต้อง login ซ้ำ
async function RedirectIfSignedIn() {
  if (await getCurrentUser()) redirect("/");
  return null;
}

const LoginPage = () => {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <Login />
    </>
  );
};

export default LoginPage;
