import { existsSync } from 'node:fs';
import { app } from '#lib/server/app.ts';
import type { Post } from '#lib/server/core/types.ts';
import { displayName } from '#lib/server/media/media.ts';
import type { PostView, WatchedVideo } from '#lib/types.ts';
import type { LayoutServerLoad } from './$types';

const view = (post: Post): PostView => ({ ...post, file: displayName(post.mediaPath), hasMedia: existsSync(post.mediaPath) });

/** Everything the shell, the New post dialog and the queue and calendar pages show. Re-read every few seconds by the layout. */
export const load: LayoutServerLoad = () => {
	const { scheduler, service, dryRun } = app();
	const { upcoming, failed, posted } = service.overview();
	const watched: WatchedVideo[] = service.watched().map(({ name, path, size, scheduled }) => ({ name, path, size, scheduled }));
	return {
		scheduler: scheduler.status(),
		dryRun,
		mode: service.mode(),
		expiring: service.expiring(),
		brokenLogins: service.brokenLogins(),
		upcoming: upcoming.map(view),
		failed: failed.map(view),
		posted: posted.map(view),
		accounts: service.accounts(),
		watchDir: service.watchDir(),
		watched,
		now: Date.now(),
	};
};
