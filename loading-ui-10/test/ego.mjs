// ego-browser regression launcher: node loading-ui-10/test/ego.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, 'ui.mjs'), 'utf8');
const child = spawn('ego-browser', ['nodejs'], { stdio: ['pipe', 'inherit', 'inherit'] });
child.on('error', (e) => {
  console.error('Failed to launch ego-browser: ' + e.message);
  process.exit(1);
});
child.on('exit', (code) => process.exit(code === null ? 1 : code));
child.stdin.end('globalThis.__CASE_DIR = ' + JSON.stringify(path.resolve(here, '..')) + ';\n' + src);
