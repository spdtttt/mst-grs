import { Router } from 'express';
import { z } from 'zod';
import { isValidCitizenId, normalizeCitizenId } from '../../shared/citizenId.js';
import * as teacherRegisterService from './teacher_register.service.js';

const citizenId = z.string().transform(normalizeCitizenId).refine(isValidCitizenId, 'เลขบัตรประชาชนไม่ถูกต้อง');
const name = {
  namePrefix: z.string().trim().min(1).max(40),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
};
const password = z.string().min(8, 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร').max(128);

const teacherRegisterSchema = z.object({ ...name, citizenId, password });

export type TeacherRegisterInput = z.infer<typeof teacherRegisterSchema>;

export const teacher_registerRouter = Router();

teacher_registerRouter.post('/', async (req, res) => {
  const input = teacherRegisterSchema.parse(req.body);
  await teacherRegisterService.registerTeacher(input);
  res.status(204).end();
});
