import type { Request, RequestHandler } from 'express';
import { z } from 'zod';
import { HttpError } from '../../shared/errors.js';
import type { Role } from '../profiles/profiles.service.js';
import * as authService from './auth.service.js';

export const SESSION_COOKIE = 'session';

// cookie ที่ไม่ใช่ uuid (ถูกแก้หรือเสีย) ถือว่าไม่มี session
export function readSessionId(req: Request): string | undefined {
  const value = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  return value && z.uuid().safeParse(value).success ? value : undefined;
}

// เช็คจาก role ของ session (role ที่เลือกตอน login) ไม่ใช่ทุก role ที่บัญชีมี
// ผู้ใช้ที่ผ่านจะอยู่ใน res.locals.user
// ตัวอย่าง: router.post('/', requireRole('admin'), handler)
export function requireRole(...roles: Role[]): RequestHandler {
  return async (req, res, next) => {
    const sessionId = readSessionId(req);
    if (!sessionId) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
    const user = await authService.getSessionUser(sessionId);
    if (!roles.includes(user.role as Role)) throw new HttpError(403, 'ไม่มีสิทธิ์ใช้งานส่วนนี้');
    res.locals.user = user;
    next();
  };
}
