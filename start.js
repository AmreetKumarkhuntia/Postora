// Entry of the Node app: `npm start` after `npm run build`, and what the desktop shell runs as its hidden child.
import { spawn } from 'node:child_process';

process.title = 'Postora';
process.env.HOST ??= '127.0.0.1'; // the dashboard has no login, so it never listens on the network
process.env.PORT ??= '7496';
process.env.ORIGIN ??= `http://localhost:${process.env.PORT}`;
process.env.BODY_SIZE_LIMIT ??= 'Infinity'; // video uploads

const url = process.env.ORIGIN;
const up = () =>
	fetch(`http://127.0.0.1:${process.env.PORT}/`).then(
		() => true,
		() => false,
	);

function show() {
	if (process.env.POSTORA_NO_OPEN === '1') return;
	// Windows: an Edge app window, without tabs or address bar. Elsewhere: the default browser.
	const [command, args] =
		process.platform === 'win32' ? ['cmd', ['/c', 'start', '', 'msedge', `--app=${url}`]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
	spawn(command, args, { detached: true, stdio: 'ignore' })
		.on('error', () => console.log(`Open ${url} in a browser.`))
		.unref();
}

if (await up()) {
	// Already running: starting it again only brings the dashboard up.
	show();
} else {
	await import('./build/index.js');
	for (let i = 0; i < 50 && !(await up()); i++) await new Promise((resolve) => setTimeout(resolve, 200));
	console.log(`Postora is running at ${url}. Close this window to stop it.`);
	show();
}
