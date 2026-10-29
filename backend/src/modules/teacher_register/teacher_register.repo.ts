import type pg from 'pg';
import { pool } from '../../shared/db.js';

// ตั้งรหัสผ่านให้เฉพาะบัญชีครูที่ข้อมูลตรงทุกช่องและยังไม่เคยตั้งรหัสผ่าน คืน false ถ้าไม่มีแถวไหนตรง
export async function setTeacherPassword(
  citizenIdHash: string,
  namePrefix: string,
  firstName: string,
  lastName: string,
  password: string,
  db: pg.Pool | pg.PoolClient = pool,
) {
  const { rowCount } = await db.query(
    `UPDATE public.profiles SET password = $5
     WHERE role = 'teacher' AND citizen_id_hash = $1
       AND name_prefix = $2 AND first_name = $3 AND last_name = $4
       AND password IS NULL`,
    [citizenIdHash, namePrefix, firstName, lastName, password],
  );
  return rowCount === 1;
}
