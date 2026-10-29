import { randomUUID } from 'node:crypto';
import { hashCitizenId, normalizeCitizenId } from '../../shared/citizenId.js';
import { HttpError } from '../../shared/errors.js';
import * as profilesService from '../profiles/profiles.service.js';
import * as authRepo from './auth.repo.js';

export const SESSION_DAYS = 7;
export const MAX_ATTEMPTS = 5;
export const ATTEMPT_WINDOW_MINUTES = 15;

// bucket ห้ามเก็บเลขบัตรตรง ๆ จึงใช้ hash แทน
function attemptBucket(role: profilesService.Role, identifier: string) {
  const key = role === 'student' || role === 'manager' ? identifier : hashCitizenId(normalizeCitizenId(identifier));
  return `${role}:${key}`;
}

export async function login(role: profilesService.Role, identifier: string, password: string) {
  const bucket = attemptBucket(role, identifier);
  if (await authRepo.recordAttempt(bucket, ATTEMPT_WINDOW_MINUTES) > MAX_ATTEMPTS) {
    throw new HttpError(429, `เข้าสู่ระบบผิดหลายครั้งเกินไป กรุณารอ ${ATTEMPT_WINDOW_MINUTES} นาทีแล้วลองใหม่`);
  }

  const user = await profilesService.verifyCredentials(role, identifier, password);
  if (!user) throw new HttpError(401, 'ข้อมูลเข้าสู่ระบบไม่ถูกต้อง');

  await authRepo.clearAttempts(bucket);
  // shortcut: เก็บ session id ดิบใน DB ถ้า DB หลุด session ที่ยังไม่หมดอายุถูกนำไปใช้ได้, เปลี่ยนเป็นเก็บ hash เมื่อพร้อมแก้ schema
  const sessionId = randomUUID();
  await authRepo.insertSession(sessionId, user.id, role);
  return { sessionId, user: { id: user.id, role, fullName: user.fullName } };
}

export async function getSessionUser(sessionId: string) {
  const row = await authRepo.findSession(sessionId, SESSION_DAYS);
  if (!row) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
  return { id: row.user_id, role: row.role, fullName: row.full_name };
}

export async function logout(sessionId: string) {
  await authRepo.deleteSession(sessionId);
}
