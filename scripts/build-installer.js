// Builds dist/Postora-Setup-<version>.exe: the built app, its production dependencies and Node.js, wrapped by Inno Setup.
import { execFileSync, execSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

if (process.platform !== 'win32') throw new Error('The installer is built on Windows.');

const iscc = [
	process.env.ISCC,
	join(process.env['ProgramFiles(x86)'] ?? '', 'Inno Setup 6', 'ISCC.exe'),
	join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Inno Setup 6', 'ISCC.exe'),
].find((path) => path && existsSync(path));
if (!iscc) throw new Error('Inno Setup 6 was not found. Install it (winget install JRSoftware.InnoSetup) or set ISCC to the path of ISCC.exe.');

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const app = join('dist', 'app');
const run = (command, cwd = '.') => execSync(command, { cwd, stdio: 'inherit' });

run('npm run build');
rmSync(app, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
cpSync('build', join(app, 'build'), { recursive: true });
for (const file of ['start.js', 'package.json', 'package-lock.json', 'LICENSE']) copyFileSync(file, join(app, file));
copyFileSync(join('installer', 'THIRD-PARTY-NOTICES.txt'), join(app, 'THIRD-PARTY-NOTICES.txt'));
// Scripts are skipped because "prepare" calls svelte-kit, a dev dependency that is not installed here.
run('npm ci --omit=dev --ignore-scripts --no-audit --no-fund', app);
// The Node.js running this build becomes the app's runtime, so the PC it is installed on needs none.
copyFileSync(process.execPath, join(app, 'node.exe'));

execFileSync(iscc, [`/DAppVersion=${version}`, '/Qp', join('installer', 'postora.iss')], { stdio: 'inherit' });
console.log(`\nInstaller: dist\\Postora-Setup-${version}.exe`);
