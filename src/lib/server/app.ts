import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createScheduler } from './core/scheduler';
import type { Scheduler } from './core/types';
import { createMedia } from './media/media';
import { createSociocon } from './platforms/sociocon';
import { createService } from './service/service';
import { openStore } from './store/sqlite';

const LOGIN_CHECK_MS = 6 * 60 * 60_000;

/** The only place that knows which storage, platforms and scheduler make up Postora. */
function create() {
	const dataDir = process.env.POSTORA_DATA_DIR ?? join(homedir(), '.postora');
	mkdirSync(dataDir, { recursive: true });
	const dryRun = process.env.POSTORA_DRY_RUN === '1';

	const { posts, settings } = openStore(join(dataDir, 'postora.db'));
	const media = createMedia(join(dataDir, 'media'), () => settings.get('watchDir') || undefined);
	const sociocon = createSociocon({ dryRun, brokenInDryRun: (process.env.POSTORA_DRY_RUN_BROKEN_LOGIN ?? '').split(',').filter(Boolean) });
	const service = createService({
		posts,
		settings,
		accounts: sociocon.accounts,
		publisher: sociocon.publisher,
		media,
		kick: () => void scheduler.tick(),
	});
	const scheduler: Scheduler = createScheduler({
		queue: posts,
		publisher: sociocon.publisher,
		paused: () => service.mode() === 'staging',
		// The upload was only a copy for posting: free it once no waiting post needs it.
		onPosted: (post) => {
			if (!posts.mediaInUse(post.mediaPath)) media.removeUpload(post.mediaPath);
		},
	});
	media.sweep(posts.mediaPaths(), Date.now());

	let started = false;
	/** Begins the background work: the queue, and a look at every login now and every few hours. */
	function start() {
		if (started) return;
		started = true;
		scheduler.start();
		const checkLogins = () => void service.checkLogins().catch((error) => console.error('[logins] check failed', error));
		checkLogins();
		setInterval(checkLogins, LOGIN_CHECK_MS);
	}

	return { scheduler, service, media, dryRun, start };
}

// One app per process. Vite re-runs this module on edits in dev, and a second scheduler would post everything twice.
const holder = globalThis as { __postora?: ReturnType<typeof create> };

/** Created on first use: importing this file (as `vite build` does) must not open the database. */
export const app = () => (holder.__postora ??= create());
