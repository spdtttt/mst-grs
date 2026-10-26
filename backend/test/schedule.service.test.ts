import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scheduleStatus } from '../src/modules/schedule/schedule.service.js';

const opens = new Date('2026-11-01T00:00:00+07:00');
const closes = new Date('2026-11-15T00:00:00+07:00');

test('scheduleStatus', () => {
  assert.equal(scheduleStatus(null, null, opens), 'not_set');
  assert.equal(scheduleStatus(opens, closes, new Date('2026-10-31T23:59:59+07:00')), 'upcoming');
  assert.equal(scheduleStatus(opens, closes, opens), 'open');
  assert.equal(scheduleStatus(opens, closes, new Date('2026-11-14T23:59:59+07:00')), 'open');
  assert.equal(scheduleStatus(opens, closes, closes), 'closed');
});
