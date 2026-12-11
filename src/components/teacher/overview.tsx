// shortcut: ยังเป็นหน้าเปล่า มีแค่หัวข้อ ใส่สถิติเมื่อกำหนดว่าครูต้องเห็นตัวเลขอะไรบ้าง
export function Overview(): React.JSX.Element {
  return (
    <main className="w-full max-w-5xl p-6 sm:px-8 sm:py-6">
      <header>
        <p className="text-xl text-[#4e5155] font-medium">ภาพรวมสถิติ</p>
      </header>
    </main>
  );
}
