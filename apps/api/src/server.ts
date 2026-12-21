import { createApp } from './app.js';
import { config } from './config.js';
import { logInfo } from './middleware/context.js';
import { pool } from './db.js';

const app = createApp();

const server = app.listen(config.port, () => {
  logInfo('zambid_api_started', {
    port: config.port,
    nodeEnv: config.nodeEnv,
    sandboxMode: config.sandboxMode,
  });
});

async function shutdown(signal: string) {
  logInfo('zambid_api_shutting_down', { signal });
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
