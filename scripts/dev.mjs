import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const processes = [
  spawn(process.execPath, ['--watch', 'src/server.js'], {
    cwd: path.join(rootDir, 'backend'),
    stdio: 'inherit'
  }),
  spawn(process.execPath, ['--watch', 'server.js'], {
    cwd: path.join(rootDir, 'frontend'),
    stdio: 'inherit'
  })
];

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of processes) {
    if (!child.killed) child.kill('SIGTERM');
  }
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

for (const child of processes) {
  child.on('exit', (code) => {
    if (!shuttingDown && code && code !== 0) {
      shutdown(code);
    }
  });
}
