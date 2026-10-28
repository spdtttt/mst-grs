import type pg from 'pg';
import { pool } from '../../shared/db.js';

// นับครั้งที่พยายาม login ต่อ bucket ภายในหน้าต่างเวลา; หมดหน้าต่างแล้วเริ่มนับใหม่
export async function recordAttempt(bucket: string, windowMinutes: number, db: pg.Pool | pg.PoolClient = pool) {
  const { rows } = await db.query<{ attempts: number }>(
    `INSERT INTO public.login_attempts (bucket, window_start, attempts) VALUES ($1, now(), 1)
     ON CONFLICT (bucket) DO UPDATE SET
       attempts = CASE WHEN login_attempts.window_start < now() - make_interval(mins => $2)
                       THEN 1 ELSE login_attempts.attempts + 1 END,
       window_start = CASE WHEN login_attempts.window_start < now() - make_interval(mins => $2)
                           THEN now() ELSE login_attempts.window_start END
     RETURNING attempts`,
    [bucket, windowMinutes],
  );
  return rows[0].attempts;
}

export async function clearAttempts(bucket: string, db: pg.Pool | pg.PoolClient = pool) {
  await db.query('DELETE FROM public.login_attempts WHERE bucket = $1', [bucket]);
}

export async function insertSession(sessionId: string, userId: string, role: string, db: pg.Pool | pg.PoolClient = pool) {
  await db.query(
    'INSERT INTO public.login_role_sessions (session_id, user_id, role) VALUES ($1, $2, $3)',
    [sessionId, userId, role],
  );
}

// session ที่เกินอายุถือว่าไม่มี
export async function findSession(sessionId: string, maxAgeDays: number, db: pg.Pool | pg.PoolClient = pool) {
  const { rows } = await db.query<{ user_id: string; role: string; full_name: string }>(
    `SELECT s.user_id, s.role, i.full_name
     FROM public.login_role_sessions s
     JOIN public.profile_identities i ON i.id = s.user_id
     WHERE s.session_id = $1 AND s.created_at > now() - make_interval(days => $2)`,
    [sessionId, maxAgeDays],
  );
  return rows[0];
}

export async function deleteSession(sessionId: string, db: pg.Pool | pg.PoolClient = pool) {
  await db.query('DELETE FROM public.login_role_sessions WHERE session_id = $1', [sessionId]);
}
