import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

// โยนจาก service เมื่อต้องการตอบ status อื่นที่ไม่ใช่ 500
// ตัวอย่าง: throw new HttpError(404, 'ไม่พบรายการเกรด');
export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Express 5 ส่ง error จาก async handler มาที่นี่เอง ไม่ต้อง try/catch ใน route
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  // schema.parse(req.body) ใน route ไม่ผ่าน
  if (err instanceof ZodError) {
    res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง', issues: err.issues });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  // error จาก express.json() เช่น body ไม่ใช่ JSON ที่ถูกต้อง
  if (err?.expose && typeof err.status === 'number') {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error('[api] unhandled error:', err);
  res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในระบบ' });
};