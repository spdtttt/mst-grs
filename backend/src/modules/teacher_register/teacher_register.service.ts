import { hashCitizenId } from '../../shared/citizenId.js';
import { HttpError } from '../../shared/errors.js';
import { hashPassword } from '../../shared/password.js';
import * as authRepo from '../auth/auth.repo.js';
import { ATTEMPT_WINDOW_MINUTES, MAX_ATTEMPTS } from '../auth/auth.service.js';
import * as teacherRegisterRepo from './teacher_register.repo.js';
import type { TeacherRegisterInput } from './teacher_register.routes.js';

export async function registerTeacher(input: TeacherRegisterInput) {
  const citizenIdHash = hashCitizenId(input.citizenId);
  // นับต่อเลขบัตร กันการเดาชื่อ-นามสกุลของครูคนเดียวซ้ำ ๆ; เช็คก่อน hash รหัสผ่านเพื่อไม่เปลือง CPU
  const bucket = `teacher_register:${citizenIdHash}`;
  if (await authRepo.recordAttempt(bucket, ATTEMPT_WINDOW_MINUTES) > MAX_ATTEMPTS) {
    throw new HttpError(429, `ลงทะเบียนผิดหลายครั้งเกินไป กรุณารอ ${ATTEMPT_WINDOW_MINUTES} นาทีแล้วลองใหม่`);
  }

  const updated = await teacherRegisterRepo.setTeacherPassword(
    citizenIdHash,
    input.namePrefix,
    input.firstName,
    input.lastName,
    await hashPassword(input.password),
  );
  // ไม่บอกว่าผิดช่องไหน กันการเดาข้อมูลทีละช่อง
  if (!updated) throw new HttpError(400, 'ข้อมูลไม่ตรงกับในระบบ หรือบัญชีนี้ตั้งรหัสผ่านไปแล้ว');

  await authRepo.clearAttempts(bucket);
}
