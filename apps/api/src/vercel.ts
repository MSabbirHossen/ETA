import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';
import { initializeServices } from './services.js';

/**
 * The API as a Vercel function. Vercel handles the listening and the shutdown.
 * The minute scheduler is not started, because functions are paused between requests:
 * have a scheduler send POST /api/v1/cron/run instead.
 */
initializeServices();
await connectDatabase();

export default createApp();
