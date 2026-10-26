import { Router } from 'express';
import * as scheduleService from './schedule.service.js';

export const scheduleRouter = Router();

scheduleRouter.get('/', async (_req, res) => {
  res.json(await scheduleService.getSchedule());
});
