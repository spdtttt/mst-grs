import { HttpError } from '../../shared/errors.js';
import * as scheduleRepo from './schedule.repo.js';

export type ScheduleStatus = 'not_set' | 'upcoming' | 'open' | 'closed';

export function scheduleStatus(opensAt: Date | null, closesAt: Date | null, now: Date): ScheduleStatus {
  if (!opensAt || !closesAt) return 'not_set';
  if (now < opensAt) return 'upcoming';
  if (now < closesAt) return 'open';
  return 'closed';
}

export async function getSchedule(now = new Date()) {
  const row = await scheduleRepo.findSchedule();
  if (!row) throw new HttpError(404, 'ยังไม่ได้ตั้งค่ากำหนดการ');

  const status = scheduleStatus(row.opens_at, row.closes_at, now);
  return {
    opensAt: row.opens_at,
    closesAt: row.closes_at,
    notice: row.notice,
    status,
    isOpen: status === 'open',
  };
}
