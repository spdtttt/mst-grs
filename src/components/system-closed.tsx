// แทนเนื้อหาของหน้า role อื่นที่ไม่ใช่ admin ตอนอยู่นอกช่วงวันที่เปิดระบบ (ดู rolePage)
export function SystemClosed({ message }: { message: string }): React.JSX.Element {
  return (
    <div className="mx-auto w-full max-w-xl p-6 sm:p-10">
      <div role="status" className="bg-warning-soft p-8 text-center">
        <h1 className="text-ink text-2xl font-semibold">ระบบปิดให้บริการ</h1>
        <p className="text-ink mt-3">{message}</p>
        <p className="text-muted mt-3 text-sm">หากมีข้อสงสัยกรุณาติดต่อผู้ดูแลระบบของโรงเรียน</p>
      </div>
    </div>
  );
}
