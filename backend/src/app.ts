import express from 'express';
import { healthRouter } from './modules/health/health.routes.js';
import { scheduleRouter } from './modules/schedule/schedule.routes.js';
import { errorHandler } from './shared/errors.js';

const app = express();
app.use(express.json());

app.use('/api/health', healthRouter);
app.use('/api/schedule', scheduleRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'ไม่พบ endpoint' });
});
app.use(errorHandler);

export default app;