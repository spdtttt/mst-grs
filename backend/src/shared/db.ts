import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
});

// connection ที่ว่างอยู่ใน pool เกิดหลุด (เช่น database restart) จะมาที่นี่
// ถ้าไม่ดักไว้ โปรแกรมทั้งตัวจะล่ม
pool.on('error', (err) => {
  console.error('[db] idle client error:', err.message);
});

// ใช้เมื่อหลายคำสั่งต้องสำเร็จพร้อมกัน หรือไม่สำเร็จทั้งหมด
// ตัวอย่าง: await withTransaction(async (client) => { await client.query(...); await client.query(...); });
export async function withTransaction<T>(
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}