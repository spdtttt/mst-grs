import { NextResponse, type NextRequest } from "next/server";

// ไม่มี cookie session เลย ไปหน้า login ทันที
// ถ้ามี cookie แต่หมดอายุหรือถูก logout แล้ว หน้า / จะถาม backend แล้ว redirect เอง
export function proxy(request: NextRequest) {
  // ไฟล์ใน public (รูป, manifest) ต้องโหลดได้แม้ยังไม่ login
  // เช็คในโค้ดเพราะ Next ตัด backslash ของ \. ใน matcher ทิ้ง ทำให้ยกเว้นทุก path
  if (/\.[^/]+$/.test(request.nextUrl.pathname)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: [
    {
      source: "/((?!login|api|_next/static|_next/image|register).*)",
      missing: [{ type: "cookie", key: "session" }],
    },
  ],
};
