// Puts everything the desktop app runs into dist/app: the built Node app, its production dependencies and Node.js.
// `tauri build` calls this first and ships the folder as the app's resources.
import { execSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const app = join('dist', 'app');
const run = (command, cwd = '.') => execSync(command, { cwd, stdio: 'inherit' });

run('npm run build');
rmSync(app, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
cpSync('build', join(app, 'build'), { recursive: true });
for (const file of ['start.js', 'package.json', 'package-lock.json', 'LICENSE', 'THIRD-PARTY-NOTICES.txt']) copyFileSync(file, join(app, file));
// Scripts are skipped because "prepare" calls svelte-kit, a dev dependency that is not installed here.
run('npm ci --omit=dev --ignore-scripts --no-audit --no-fund', app);
// The Node.js running this build becomes the app's runtime, so the PC it is installed on needs none.
copyFileSync(process.execPath, join(app, process.platform === 'win32' ? 'node.exe' : 'node'));
