// อ่าน environment variable ที่เดียวทั้งโปรเจกต์
// ถ้าค่าไหนขาดหรือผิดรูปแบบ โปรแกรมจะหยุดตั้งแต่ตอนเริ่ม พร้อมบอกว่าตัวไหนผิด
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().startsWith('postgresql://', 'ต้องขึ้นต้นด้วย postgresql://'),
  CORS_ORIGIN: z.string().url('ต้องเป็น URL เช่น http://localhost:3000'),
  // สร้างด้วย openssl rand -hex 32 ห้ามเปลี่ยนหลังมีข้อมูลแล้ว ไม่งั้นค้นหาหรือถอดรหัสเลขบัตรเดิมไม่ได้
  CITIZEN_ID_HMAC_KEY: z.string().regex(/^[0-9a-f]{64}$/, 'ต้องเป็น hex 64 ตัว (openssl rand -hex 32)'),
  CITIZEN_ID_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/, 'ต้องเป็น hex 64 ตัว (openssl rand -hex 32)'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('ตั้งค่า environment variable ไม่ถูกต้อง:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const config = {
  env: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  databaseUrl: parsed.data.DATABASE_URL,
  corsOrigin: parsed.data.CORS_ORIGIN,
  isProduction: parsed.data.NODE_ENV === 'production',
  citizenIdHmacKey: Buffer.from(parsed.data.CITIZEN_ID_HMAC_KEY, 'hex'),
  citizenIdEncryptionKey: Buffer.from(parsed.data.CITIZEN_ID_ENCRYPTION_KEY, 'hex'),
};
