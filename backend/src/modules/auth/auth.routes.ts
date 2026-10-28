import { Router, type CookieOptions } from 'express';
import { z } from 'zod';
import { readSessionId, SESSION_COOKIE as COOKIE_NAME } from './auth.middleware.js';
import * as authService from './auth.service.js';

const cookieOptions: CookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' };

const loginSchema = z.object({
  role: z.enum(['student', 'teacher', 'academic', 'admin', 'manager']),
  identifier: z.string().trim().min(1).max(40),
  password: z.string().min(1).max(128),
});

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const { role, identifier, password } = loginSchema.parse(req.body);
  const { sessionId, user } = await authService.login(role, identifier, password);
  res.cookie(COOKIE_NAME, sessionId, { ...cookieOptions, maxAge: authService.SESSION_DAYS * 24 * 60 * 60 * 1000 });
  res.json(user);
});

authRouter.get('/me', async (req, res) => {
  const sessionId = readSessionId(req);
  if (!sessionId) {
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบ' });
    return;
  }
  res.json(await authService.getSessionUser(sessionId));
});

authRouter.post('/logout', async (req, res) => {
  const sessionId = readSessionId(req);
  if (sessionId) await authService.logout(sessionId);
  res.clearCookie(COOKIE_NAME, cookieOptions);
  res.status(204).end();
});
