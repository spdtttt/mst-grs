import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { encryptCitizenId, hashCitizenId } from '../../shared/citizenId.js';
import { withTransaction } from '../../shared/db.js';
import { HttpError } from '../../shared/errors.js';
import { hashPassword } from '../../shared/password.js';
import * as profilesRepo from './profiles.repo.js';
import type { CreateProfileInput } from './profiles.routes.js';

const DUPLICATE_MESSAGES: Record<string, string> = {
  profiles_student_code_key: 'รหัสนักเรียนนี้มีบัญชีอยู่แล้ว',
  profiles_citizen_id_hash: 'เลขบัตรประชาชนนี้มีบัญชีอยู่แล้ว',
  profiles_manager_username: 'ชื่อผู้ใช้นี้มีอยู่แล้ว',
};

// ตรงกับ check constraint ของ profile_roles
const STAFF_ROLES = new Set(['teacher', 'academic', 'admin']);

export async function createProfile(input: CreateProfileInput) {
  const fullName = `${input.namePrefix}${input.firstName} ${input.lastName}`;
  if (fullName.length > 150) throw new HttpError(400, 'ชื่อ-นามสกุลยาวเกิน 150 ตัวอักษร');

  const profile: profilesRepo.NewProfile = {
    id: randomUUID(),
    role: input.role,
    fullName,
    namePrefix: input.namePrefix,
    firstName: input.firstName,
    lastName: input.lastName,
    studentCode: null,
    classroom: null,
    rollNumber: null,
    citizenIdEncrypted: null,
    citizenIdHash: null,
    username: null,
    password: null,
    learningSubjectGroup: null,
  };

  if (input.role === 'student') {
    profile.studentCode = input.studentCode;
    profile.classroom = input.classroom;
    profile.rollNumber = input.rollNumber;
    profile.citizenIdEncrypted = encryptCitizenId(input.citizenId);
    profile.citizenIdHash = hashCitizenId(input.citizenId);
  } else if (input.role === 'manager') {
    profile.username = input.username;
  } else {
    profile.citizenIdEncrypted = encryptCitizenId(input.citizenId);
    profile.citizenIdHash = hashCitizenId(input.citizenId);
    profile.learningSubjectGroup = input.learningSubjectGroup || null;
  }
  if ('password' in input) profile.password = await hashPassword(input.password);

  const isStaff = input.role !== 'student' && input.role !== 'manager';

  try {
    return await withTransaction(async (client) => {
      // บุคลากร 1 คนมีได้หลายบทบาท: เลขบัตรซ้ำกับบัญชีบุคลากรเดิม = เพิ่มบทบาทให้บัญชีนั้นแทนการสร้างใหม่
      const existing = isStaff && profile.citizenIdHash
        ? await profilesRepo.findByCitizenIdHash(profile.citizenIdHash, client)
        : undefined;
      if (existing) {
        if (!STAFF_ROLES.has(existing.role)) throw new HttpError(409, 'เลขบัตรประชาชนนี้เป็นบัญชีนักเรียนอยู่แล้ว');
        const added = await profilesRepo.insertRole(existing.id, input.role, client);
        if (!added || existing.role === input.role) throw new HttpError(409, 'บัญชีนี้มีบทบาทนี้อยู่แล้ว');
        // รหัสผ่านมีค่าเดียวต่อบัญชี: ไม่เขียนทับรหัสที่เจ้าของบัญชีตั้งไว้แล้ว
        if (profile.password) await profilesRepo.setPasswordIfMissing(existing.id, profile.password, client);
        return { created: false, id: existing.id, role: input.role, fullName: existing.full_name };
      }

      await profilesRepo.insertIdentity(profile.id, fullName, client);
      await profilesRepo.insertProfile(profile, client);
      if (isStaff) await profilesRepo.insertRole(profile.id, input.role, client);
      return { created: true, id: profile.id, role: profile.role, fullName };
    });
  } catch (err) {
    if (err instanceof pg.DatabaseError && err.code === '23505') {
      throw new HttpError(409, DUPLICATE_MESSAGES[err.constraint ?? ''] ?? 'ข้อมูลซ้ำกับบัญชีที่มีอยู่แล้ว');
    }
    throw err;
  }
}
