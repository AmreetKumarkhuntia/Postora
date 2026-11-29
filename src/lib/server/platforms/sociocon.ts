import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { AccountStore, InstagramConnector, YouTubeConnector } from 'sociocon';
import { PermanentError, type Accounts, type Post, type Publisher } from '../core/types';

/** Reel fields Postora reads from sociocon's listMedia (typed `unknown[]` there). */
interface Reel {
	id: string;
	caption?: string;
	permalink?: string;
	timestamp?: string;
}

// shortcut: "already posted?" matches a recent item by title/caption, so two posts with identical text to one
// account inside the same retry window can be mistaken for each other; store sociocon ids if it ever supports an idempotency key.
const SKEW_MS = 60_000;
const since = (time: string | undefined, post: Post) => time !== undefined && Date.parse(time) >= (post.startedAt ?? 0) - SKEW_MS;

/** Adds the checks every publisher needs, whatever the platform. */
function checked(publisher: Publisher): Publisher {
	return {
		check: (text) => publisher.check(text),
		findPublished: (post) => publisher.findPublished(post),
		async publish(post) {
			if (!existsSync(post.mediaPath)) throw new PermanentError(`The video file is gone: ${post.mediaPath}`);
			try {
				return await publisher.publish(post);
			} catch (error) {
				// sociocon validates with its own zod copy, so instanceof would not match.
				if (error instanceof Error && error.name === 'ZodError') throw new PermanentError(`sociocon rejected the post: ${error.message}`);
				throw error;
			}
		},
	};
}

/** The sociocon side of Postora: who is connected, and how a Post becomes a Short or a Reel. */
export function createSociocon(dryRun = false): { accounts: Accounts; publisher(platform: string): Publisher | undefined } {
	const store = new AccountStore();
	// A connector caches its API client per account, so make one per call: a login renewed elsewhere is picked up at once.
	const connectors = {
		youtube: () => new YouTubeConnector(store),
		instagram: () => new InstagramConnector(store),
	};
	const connector = (platform: string) => {
		if (!Object.hasOwn(connectors, platform)) throw new Error(`Unknown platform "${platform}".`);
		return connectors[platform as keyof typeof connectors]();
	};

	const publishers: Record<string, Publisher> = {
		youtube: {
			check({ title, caption }) {
				if (!title) return 'YouTube needs a title.';
				if (title.length > 100) return `YouTube titles can have 100 characters; this one has ${title.length}.`;
				if (/[<>]/.test(title + caption)) return 'YouTube does not accept < or > in a title or description.';
				if (caption.length > 5000) return `YouTube descriptions can have 5000 characters; this one has ${caption.length}.`;
			},
			async publish(post) {
				const video = await connectors.youtube().uploadVideo({
					account_id: post.accountId,
					file_path: post.mediaPath,
					title: post.title,
					description: post.caption,
					privacy: 'public',
				});
				return { id: video.video_id, url: video.url };
			},
			async findPublished(post) {
				const { videos } = await connectors.youtube().listVideos({ account_id: post.accountId, max_results: 10 });
				const video = videos.find((v) => v.title?.trim() === post.title.trim() && since(v.published_at, post));
				return video && { id: video.video_id, url: video.url };
			},
		},
		instagram: {
			check({ caption }) {
				if (caption.length > 2200) return `Instagram captions can have 2200 characters; this one has ${caption.length}.`;
			},
			async publish(post) {
				const reel = await connectors.instagram().publishReel({ account_id: post.accountId, file_path: post.mediaPath, caption: post.caption });
				return { id: reel.media_id, url: reel.permalink };
			},
			async findPublished(post) {
				const { media } = await connectors.instagram().listMedia({ account_id: post.accountId, limit: 10 });
				const reel = (media as Reel[]).find((m) => (m.caption ?? '').trim() === post.caption.trim() && since(m.timestamp, post));
				return reel && { id: reel.id, url: reel.permalink };
			},
		},
	};

	// POSTORA_DRY_RUN=1: goes through the whole queue without touching any account.
	const pretend = (real: Publisher): Publisher => ({
		check: real.check,
		async publish(post) {
			await sleep(5_000);
			console.log(`[dry run] would post ${post.mediaPath} to ${post.accountId}`);
			return { id: `dry-run-${post.id}` };
		},
		findPublished: async () => undefined,
	});

	return {
		publisher(platform) {
			if (!Object.hasOwn(publishers, platform)) return undefined;
			const real = publishers[platform]!;
			return checked(dryRun ? pretend(real) : real);
		},
		accounts: {
			platforms: Object.keys(connectors),
			list: () => store.list(),
			connect: (platform) => connector(platform).connect(),
			async disconnect(id) {
				const account = store.get(id);
				if (!account) return;
				try {
					await connector(account.platform).disconnect(account);
				} finally {
					// Forget the login here even if revoking it on the platform failed.
					store.remove(id);
				}
			},
		},
	};
}
