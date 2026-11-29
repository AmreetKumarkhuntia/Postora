import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createScheduler } from './core/scheduler';
import { createMedia } from './media';
import { createSociocon } from './platforms/sociocon';
import { createService } from './service';
import { openStore } from './store/sqlite';

/** The only place that knows which storage, platforms and scheduler make up Postora. */
function create() {
	const dataDir = process.env.POSTORA_DATA_DIR ?? join(homedir(), '.postora');
	mkdirSync(dataDir, { recursive: true });
	const dryRun = process.env.POSTORA_DRY_RUN === '1';

	const { posts, settings } = openStore(join(dataDir, 'postora.db'));
	const media = createMedia(join(dataDir, 'media'), () => settings.get('watchDir') || undefined);
	const sociocon = createSociocon(dryRun);
	const scheduler = createScheduler({
		queue: posts,
		publisher: sociocon.publisher,
		// The upload was only a copy for posting: free it once no waiting post needs it.
		onPosted: (post) => {
			if (!posts.mediaInUse(post.mediaPath)) media.removeUpload(post.mediaPath);
		},
	});
	const service = createService({
		posts,
		settings,
		accounts: sociocon.accounts,
		publisher: sociocon.publisher,
		media,
		kick: () => void scheduler.tick(),
	});
	media.sweep(posts.mediaPaths(), Date.now());

	return { scheduler, service, media, dryRun };
}

// One app per process. Vite re-runs this module on edits in dev, and a second scheduler would post everything twice.
const holder = globalThis as { __postora?: ReturnType<typeof create> };

/** The running app, created on first use: importing this file (as `vite build` does) must not open the database. */
export const app = () => (holder.__postora ??= create());
