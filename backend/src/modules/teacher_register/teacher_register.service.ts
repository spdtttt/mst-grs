import { hashCitizenId } from '../../shared/citizenId.js';
import { HttpError } from '../../shared/errors.js';
import { hashPassword } from '../../shared/password.js';
import * as teacherRegisterRepo from './teacher_register.repo.js';
import type { TeacherRegisterInput } from './teacher_register.routes.js';

export async function registerTeacher(input: TeacherRegisterInput) {
  const updated = await teacherRegisterRepo.setTeacherPassword(
    hashCitizenId(input.citizenId),
    input.namePrefix,
    input.firstName,
    input.lastName,
    await hashPassword(input.password),
  );
  // ไม่บอกว่าผิดช่องไหน กันการเดาข้อมูลทีละช่อง
  if (!updated) throw new HttpError(400, 'ข้อมูลไม่ตรงกับในระบบ หรือบัญชีนี้ตั้งรหัสผ่านไปแล้ว');
}
