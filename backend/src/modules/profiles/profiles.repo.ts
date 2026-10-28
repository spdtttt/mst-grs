import type pg from 'pg';
import { pool } from '../../shared/db.js';

export type NewProfile = {
  id: string;
  role: string;
  fullName: string;
  namePrefix: string;
  firstName: string;
  lastName: string;
  studentCode: string | null;
  classroom: string | null;
  rollNumber: number | null;
  citizenIdEncrypted: string | null;
  citizenIdHash: string | null;
  username: string | null;
  password: string | null; // hash ของรหัสผ่าน, NULL = เจ้าของบัญชียังไม่ได้ตั้ง
  learningSubjectGroup: string | null;
};

// grade_records อ้างอิง profile_identities จึงต้องสร้างคู่กับ profiles เสมอ
export async function insertIdentity(id: string, fullName: string, db: pg.Pool | pg.PoolClient = pool) {
  await db.query('INSERT INTO public.profile_identities (id, full_name) VALUES ($1, $2)', [id, fullName]);
}

export async function insertProfile(p: NewProfile, db: pg.Pool | pg.PoolClient = pool) {
  await db.query(
    `INSERT INTO public.profiles (
       id, role, full_name, name_prefix, first_name, last_name,
       student_code, classroom, roll_number, citizen_id_encrypted,
       citizen_id_hash, username, password, learning_subject_group
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      p.id, p.role, p.fullName, p.namePrefix, p.firstName, p.lastName,
      p.studentCode, p.classroom, p.rollNumber, p.citizenIdEncrypted,
      p.citizenIdHash, p.username, p.password, p.learningSubjectGroup,
    ],
  );
}

// ใช้ตอน login: นักเรียนใช้รหัสนักเรียน + เลขบัตร
export async function findStudentLogin(studentCode: string, db: pg.Pool | pg.PoolClient = pool) {
  const { rows } = await db.query<{ id: string; full_name: string; citizen_id_hash: string | null }>(
    "SELECT id, full_name, citizen_id_hash FROM public.profiles WHERE role = 'student' AND student_code = $1",
    [studentCode],
  );
  return rows[0];
}

// บุคลากรใช้เลขบัตร + รหัสผ่าน และต้องมีบทบาทที่เลือกใน profile_roles
export async function findStaffLogin(citizenIdHash: string, role: string, db: pg.Pool | pg.PoolClient = pool) {
  const { rows } = await db.query<{ id: string; full_name: string; password: string | null }>(
    `SELECT p.id, p.full_name, p.password
     FROM public.profiles p
     JOIN public.profile_roles r ON r.profile_id = p.id AND r.role = $2
     WHERE p.citizen_id_hash = $1`,
    [citizenIdHash, role],
  );
  return rows[0];
}

export async function findManagerLogin(username: string, db: pg.Pool | pg.PoolClient = pool) {
  const { rows } = await db.query<{ id: string; full_name: string; password: string | null }>(
    "SELECT id, full_name, password FROM public.profiles WHERE role = 'manager' AND username = $1",
    [username],
  );
  return rows[0];
}

// FOR UPDATE: กันสอง request เพิ่มบทบาทหรือตั้งรหัสผ่านให้บัญชีเดียวกันพร้อมกัน
export async function findByCitizenIdHash(hash: string, db: pg.Pool | pg.PoolClient = pool) {
  const { rows } = await db.query<{ id: string; role: string; full_name: string }>(
    'SELECT id, role, full_name FROM public.profiles WHERE citizen_id_hash = $1 FOR UPDATE',
    [hash],
  );
  return rows[0];
}

// คืน false ถ้าบัญชีมีบทบาทนี้อยู่แล้ว
export async function insertRole(profileId: string, role: string, db: pg.Pool | pg.PoolClient = pool) {
  const { rowCount } = await db.query(
    'INSERT INTO public.profile_roles (profile_id, role) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [profileId, role],
  );
  return rowCount === 1;
}

export async function setPasswordIfMissing(id: string, password: string, db: pg.Pool | pg.PoolClient = pool) {
  await db.query('UPDATE public.profiles SET password = $2 WHERE id = $1 AND password IS NULL', [id, password]);
}
