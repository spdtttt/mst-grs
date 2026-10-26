import app from "./app.js";
import { config } from "./config.js";
import { pool } from "./shared/db.js";

const server = app.listen(config.port, "0.0.0.0", () => {
  console.log(`[api] listening on ${config.port} (${config.env})`);
});

// docker stop / Ctrl+C: หยุดรับ request ใหม่ รอ request ที่ค้างอยู่ให้เสร็จ แล้วปิด connection database
function shutdown(signal: string) {
  console.log(`[api] ${signal} received, shutting down`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  // ถ้าปิดไม่เสร็จใน 10 วินาที บังคับปิด
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));