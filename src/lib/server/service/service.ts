import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NewPost, Post, PostChanges, PostText } from '../core/types';
import type { Account } from '../platforms/types';
import type { Service, ServiceDeps } from './types';

const WEEK_MS = 7 * 24 * 60 * 60_000;

export function createService(deps: ServiceDeps): Service {
	const { posts, settings, accounts, media } = deps;
	const now = deps.now ?? Date.now;

	function account(id: string): Account {
		const found = accounts.list().find((a) => a.id === id);
		if (!found) throw new Error(`No connected account "${id}".`);
		return found;
	}

	function check(platform: string, text: PostText, scheduledAt: number): void {
		if (!Number.isFinite(scheduledAt)) throw new Error('That is not a valid date and time.');
		const publisher = deps.publisher(platform);
		if (!publisher) throw new Error(`Postora cannot post to "${platform}".`);
		const problem = publisher.check(text);
		if (problem) throw new Error(problem);
	}

	function existing(id: number): Post {
		const post = posts.get(id);
		if (!post) throw new Error(`No post #${id}.`);
		return post;
	}

	return {
		overview() {
			const open = posts.open();
			return {
				upcoming: open.filter((post) => post.status !== 'failed'),
				failed: open.filter((post) => post.status === 'failed'),
				posted: posts.posted(50),
			};
		},

		platforms: () => accounts.platforms,
		accounts: () => accounts.list(),
		async connect(platform) {
			const connected = await accounts.connect(platform);
			// What failed while the login was gone gets another go, without a click per post.
			const requeued = connected.reduce((count, a) => count + posts.retryFailed(a.id, now()), 0);
			if (requeued) deps.kick();
			return connected;
		},
		disconnect: (id) => accounts.disconnect(id),

		brokenLogins() {
			const connected = accounts.list();
			return accounts.broken().flatMap((id) => {
				const found = connected.find((a) => a.id === id);
				return found ? [{ accountId: found.id, label: found.label, platform: found.platform }] : [];
			});
		},
		checkLogins: () => accounts.check(),

		expiring() {
			const open = posts.open();
			return accounts.list().flatMap((a) => {
				if (!a.expiresAt) return [];
				const expiresAt = Date.parse(a.expiresAt);
				const lastPost = Math.max(0, ...open.filter((post) => post.accountId === a.id).map((post) => post.scheduledAt));
				return expiresAt - now() < WEEK_MS || lastPost > expiresAt ? [{ label: a.label, expiresAt, expired: expiresAt < now() }] : [];
			});
		},

		schedule(input) {
			if (!input.videos.length) throw new Error('Pick at least one video.');
			if (!input.accountIds.length) throw new Error('Pick at least one account.');
			if (!Number.isFinite(input.everyMs) || input.everyMs < 0) throw new Error('The gap between posts must be zero or more.');
			const targets = input.accountIds.map(account);
			const drafts: NewPost[] = input.videos.flatMap((video, i) =>
				targets.map((target) => ({
					accountId: target.id,
					platform: target.platform,
					mediaPath: video.mediaPath,
					title: video.title.trim(),
					caption: input.caption.trim(),
					scheduledAt: input.firstAt + i * input.everyMs,
				})),
			);
			for (const draft of drafts) check(draft.platform, draft, draft.scheduledAt);
			const created = drafts.map((draft) => posts.create(draft, now()));
			deps.kick();
			return created;
		},

		update(id, changes) {
			const post = existing(id);
			const next: PostChanges = {
				title: (changes.title ?? post.title).trim(),
				caption: (changes.caption ?? post.caption).trim(),
				scheduledAt: changes.scheduledAt ?? post.scheduledAt,
			};
			check(post.platform, next, next.scheduledAt);
			if (!posts.update(id, next)) throw new Error(`Post #${id} is ${post.status} and can no longer be edited.`);
			deps.kick();
			return posts.get(id)!;
		},

		runNow(id) {
			const post = existing(id);
			if (!posts.runNow(id, now())) throw new Error(`Post #${id} is ${post.status}; there is nothing to post.`);
			deps.kick();
			return posts.get(id)!;
		},

		remove(id) {
			const post = existing(id);
			if (!posts.remove(id)) throw new Error(`Post #${id} is publishing right now; delete it once that finishes.`);
			if (!posts.mediaInUse(post.mediaPath)) media.removeUpload(post.mediaPath);
		},

		postMedia(id) {
			const { mediaPath } = existing(id);
			if (!existsSync(mediaPath)) throw new Error(`The video of post #${id} is no longer on this PC.`);
			return mediaPath;
		},

		mode: () => (settings.get('mode') === 'staging' ? 'staging' : 'publishing'),
		setMode(mode) {
			if (mode !== 'staging' && mode !== 'publishing') throw new Error(`Unknown mode "${String(mode)}".`);
			settings.set('mode', mode);
			deps.kick();
		},

		watchDir: () => settings.get('watchDir') ?? '',
		setWatchDir(path) {
			const dir = path.trim() && resolve(path.trim());
			if (dir && !(existsSync(dir) && statSync(dir).isDirectory())) throw new Error(`Not a folder on this PC: ${dir}`);
			settings.set('watchDir', dir);
		},
		watched() {
			const used = new Set(posts.mediaPaths());
			return media.watched().map((file) => ({ ...file, scheduled: used.has(file.path) }));
		},
	};
}
