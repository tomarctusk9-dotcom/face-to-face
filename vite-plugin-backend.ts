import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { existsSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

export function startBackendPlugin() {
  let backendProcess = null;
  let started = false;

  return {
    name: 'start-backend',
    configureServer() {
      if (started) return;
      started = true;

      const serverPath = resolve(__dirname, 'server/index.mjs');
      const envArgs = existsSync(resolve(process.cwd(), '.env')) ? ['--env-file=.env'] : [];
      backendProcess = spawn('node', [...envArgs, serverPath], {
        cwd: process.cwd(),
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: false,
      });

      backendProcess.stdout?.on('data', (data) => {
        const msg = data.toString().trim();
        if (msg) console.log(`[backend] ${msg}`);
      });

      backendProcess.stderr?.on('data', (data) => {
        const msg = data.toString().trim();
        if (msg) console.error(`[backend] ${msg}`);
      });

      backendProcess.on('error', (err) => {
        console.error('[backend] Failed to start:', err.message);
      });

      backendProcess.on('exit', (code) => {
        if (code !== 0 && code !== null) {
          console.warn(`[backend] Process exited with code ${code}. The app will run in demo-only mode.`);
        }
      });

      process.on('exit', () => {
        if (backendProcess) {
          try { backendProcess.kill('SIGTERM'); } catch {}
        }
      });

      console.log('[backend] Starting FaceToFace backend on port 3001...');
    },
  };
}
