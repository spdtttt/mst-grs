import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { config } from '../config.js';

// ผู้ใช้อาจพิมพ์มีขีดหรือช่องว่าง เช่น 1-2345-67890-12-3
export const normalizeCitizenId = (input: string) => input.replace(/[\s-]/g, '');

// หลักที่ 13 คือ checksum ของ 12 หลักแรก
export function isValidCitizenId(id: string): boolean {
  if (!/^\d{13}$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(id[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(id[12]);
}

// ใช้ค้นหาและกันเลขบัตรซ้ำ (citizen_id_hash) เพราะค่าที่เข้ารหัสสุ่ม IV ทุกครั้ง เทียบกันตรง ๆ ไม่ได้
// ต้องมี key เพราะเลขบัตรมีแค่ 10^12 แบบ hash ธรรมดาไล่เดาย้อนกลับได้
export function hashCitizenId(id: string): string {
  return createHmac('sha256', config.citizenIdHmacKey).update(id).digest('hex');
}

// รูปแบบ v1:<iv>:<auth tag>:<ciphertext> ตาม check constraint ของ citizen_id_encrypted
export function encryptCitizenId(id: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', config.citizenIdEncryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(id, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptCitizenId(value: string): string {
  const [version, iv, tag, encrypted] = value.split(':');
  if (version !== 'v1') throw new Error(`unknown citizen id format: ${version}`);
  const decipher = createDecipheriv('aes-256-gcm', config.citizenIdEncryptionKey, Buffer.from(iv, 'hex'));
  decipher.setAuthTag(Buffer.from(tag, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, 'hex')), decipher.final()]).toString('utf8');
}
