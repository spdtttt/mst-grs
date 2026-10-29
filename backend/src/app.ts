import express from 'express';
import { authRouter } from './modules/auth/auth.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { profilesRouter } from './modules/profiles/profiles.routes.js';
import { scheduleRouter } from './modules/schedule/schedule.routes.js';
import { teacher_registerRouter } from './modules/teacher_register/teacher_register.routes.js';
import { errorHandler } from './shared/errors.js';

const app = express();
app.use(express.json());

app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/schedule', scheduleRouter);
app.use('/api/profiles', profilesRouter);
app.use('/api/teacher-register', teacher_registerRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'ไม่พบ endpoint' });
});
app.use(errorHandler);

export default app;