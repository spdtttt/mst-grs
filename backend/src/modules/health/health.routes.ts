import { Router } from 'express';
import { pool } from '../../shared/db.js';

export const healthRouter = Router();

// ใช้เช็คว่า api และ database ยังทำงานอยู่
healthRouter.get('/', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true });
});
