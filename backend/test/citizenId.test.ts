import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decryptCitizenId, encryptCitizenId, hashCitizenId, isValidCitizenId, normalizeCitizenId } from '../src/shared/citizenId.js';

// 1101700203450 ผ่าน checksum
test('isValidCitizenId', () => {
  assert.equal(isValidCitizenId('1101700203450'), true);
  assert.equal(isValidCitizenId('1101700203451'), false);
  assert.equal(isValidCitizenId('110170020345'), false);
  assert.equal(isValidCitizenId(normalizeCitizenId('1-1017-00203-45-0')), true);
});

test('citizen id hash', () => {
  assert.match(hashCitizenId('1101700203450'), /^[a-f0-9]{64}$/);
  assert.equal(hashCitizenId('1101700203450'), hashCitizenId('1101700203450'));
  assert.notEqual(hashCitizenId('1101700203450'), hashCitizenId('3100500000003'));
});

test('citizen id encryption', () => {
  const encrypted = encryptCitizenId('1101700203450');
  assert.match(encrypted, /^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]{26}$/);
  assert.notEqual(encrypted, encryptCitizenId('1101700203450'));
  assert.equal(decryptCitizenId(encrypted), '1101700203450');
});
