import app from './app.js';
import { env } from './config/env.js';

app.listen(env.port, () => {
  console.log(`[TheGiftLab Backend] Listening on port ${env.port} (${env.nodeEnv})`);
});

