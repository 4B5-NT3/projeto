import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const configFile = path.resolve(__dirname, '..', 'public', 'config.js');

const apiBaseUrl = (process.env.API_BASE_URL || '').trim().replace(/\/+$/, '');

if (!apiBaseUrl) {
  console.log('[frontend:build] API_BASE_URL não definida; mantendo detecção automática em public/config.js.');
  process.exit(0);
}

const content = `window.__APP_CONFIG__ = Object.freeze({\n  apiBaseUrl: ${JSON.stringify(apiBaseUrl)}\n});\n`;
await fs.writeFile(configFile, content, 'utf8');
console.log(`[frontend:build] public/config.js atualizado com API_BASE_URL=${apiBaseUrl}`);
