import { env } from './config/env.js';
import { createApp } from './app.js';

const app = createApp();

app.listen(env.port, () => {
  console.log(`[backend] API do Portal MEI ouvindo em http://localhost:${env.port}/api`);
});
