import type pg from 'pg';
import { pool } from '../../shared/db.js';

export type ScheduleRow = {
  opens_at: Date | null;
  closes_at: Date | null;
  notice: string;
};

// site_schedule มีแถวเดียวเสมอ (id = 1)
export async function findSchedule(db: pg.Pool | pg.PoolClient = pool): Promise<ScheduleRow | undefined> {
  const { rows } = await db.query<ScheduleRow>(
    'SELECT opens_at, closes_at, notice FROM public.site_schedule WHERE id = 1',
  );
  return rows[0];
}
