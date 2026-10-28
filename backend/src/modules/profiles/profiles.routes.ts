import { Router } from 'express';
import { z } from 'zod';
import { isValidCitizenId, normalizeCitizenId } from '../../shared/citizenId.js';
import { requireRole } from '../auth/auth.middleware.js';
import * as profilesService from './profiles.service.js';

const name = {
  namePrefix: z.string().trim().min(1).max(40),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
};
const citizenId = z.string().transform(normalizeCitizenId).refine(isValidCitizenId, 'เลขบัตรประชาชนไม่ถูกต้อง');
const password = z.string().min(8, 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร').max(128);
const staff = {
  ...name,
  citizenId,
  learningSubjectGroup: z.string().trim().max(200).optional(),
};

// student และ teacher ไม่ต้องส่งรหัสผ่าน (คุณครูตั้งเองทีหลัง) ส่วน role อื่น admin ตั้งให้ตอนสร้าง
const createProfileSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('student'),
    ...name,
    citizenId,
    studentCode: z.string().regex(/^\d{5}$/, 'รหัสนักเรียนต้องเป็นตัวเลข 5 หลัก'),
    classroom: z.string().trim().min(1).max(20),
    rollNumber: z.number().int().min(1).max(999),
  }),
  z.object({ role: z.literal('teacher'), ...staff }),
  z.object({ role: z.enum(['academic', 'admin']), ...staff, password }),
  z.object({
    role: z.literal('manager'),
    ...name,
    username: z.string().regex(/^[a-z][a-z0-9_.-]{2,39}$/, 'ชื่อผู้ใช้ต้องขึ้นต้นด้วย a-z ยาว 3-40 ตัว ใช้ได้เฉพาะ a-z 0-9 _ . -'),
    password,
  }),
]);

export type CreateProfileInput = z.infer<typeof createProfileSchema>;

export const profilesRouter = Router();

profilesRouter.post('/', requireRole('admin'), async (req, res) => {
  const input = createProfileSchema.parse(req.body);
  const result = await profilesService.createProfile(input);
  res.status(result.created ? 201 : 200).json(result);
});
