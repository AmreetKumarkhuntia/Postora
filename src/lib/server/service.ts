import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Account, Accounts, NewPost, Post, PostChanges, PostStore, Publisher, Settings } from './core/types';
import type { Media } from './media';

const WEEK_MS = 7 * 24 * 60 * 60_000;

export interface ServiceDeps {
	posts: PostStore;
	settings: Settings;
	accounts: Accounts;
	publisher(platform: string): Publisher | undefined;
	media: Media;
	/** Asks the scheduler to look at the queue now. */
	kick(): void;
	now?: () => number;
}

export interface ScheduleInput {
	/** Absolute paths, already resolved by the front end's own rule (browser name or agent path). */
	videos: { mediaPath: string; title: string }[];
	accountIds: string[];
	caption: string;
	/** Epoch ms of the first video. */
	firstAt: number;
	/** Gap between one video and the next. */
	everyMs: number;
}

export type Service = ReturnType<typeof createService>;

/**
 * Everything a front end may do. The dashboard and the MCP tools both call this and nothing below it,
 * so a rule lives in one place. Errors are thrown with a message that can be shown as is.
 */
export function createService(deps: ServiceDeps) {
	const { posts, settings, accounts, media } = deps;
	const now = deps.now ?? Date.now;

	function account(id: string): Account {
		const found = accounts.list().find((a) => a.id === id);
		if (!found) throw new Error(`No connected account "${id}".`);
		return found;
	}

	function check(platform: string, text: Pick<Post, 'title' | 'caption'>, scheduledAt: number): void {
		if (!Number.isFinite(scheduledAt)) throw new Error('That is not a valid date and time.');
		const publisher = deps.publisher(platform);
		if (!publisher) throw new Error(`Postora cannot post to "${platform}".`);
		const problem = publisher.check(text);
		if (problem) throw new Error(problem);
	}

	function editable(id: number): Post {
		const post = posts.get(id);
		if (!post) throw new Error(`No post #${id}.`);
		return post;
	}

	return {
		/** The queue: what is coming, what needs a look, what went out. */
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
		connect: (platform: string) => accounts.connect(platform),
		disconnect: (id: string) => accounts.disconnect(id),

		/** Logins that end within a week, or before a post scheduled on them. */
		expiring() {
			const open = posts.open();
			return accounts.list().flatMap((a) => {
				if (!a.expiresAt) return [];
				const expiresAt = Date.parse(a.expiresAt);
				const lastPost = Math.max(0, ...open.filter((post) => post.accountId === a.id).map((post) => post.scheduledAt));
				return expiresAt - now() < WEEK_MS || lastPost > expiresAt ? [{ label: a.label, expiresAt, expired: expiresAt < now() }] : [];
			});
		},

		/** One post per video per account; video i goes out at firstAt + i × everyMs. Nothing is stored unless all are valid. */
		schedule(input: ScheduleInput): Post[] {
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

		/** Edits a post that has not gone out; a failed one is armed again. */
		update(id: number, changes: Partial<PostChanges>): Post {
			const post = editable(id);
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

		/** Posts now (or retries a failed post) instead of waiting for its time. */
		runNow(id: number): Post {
			const post = editable(id);
			if (!posts.runNow(id, now())) throw new Error(`Post #${id} is ${post.status}; there is nothing to post.`);
			deps.kick();
			return posts.get(id)!;
		},

		remove(id: number): void {
			const post = editable(id);
			if (!posts.remove(id)) throw new Error(`Post #${id} is publishing right now; delete it once that finishes.`);
			if (!posts.mediaInUse(post.mediaPath)) media.removeUpload(post.mediaPath);
		},

		watchDir: () => settings.get('watchDir') ?? '',
		/** Sets the watched folder; an empty path turns it off. */
		setWatchDir(path: string): void {
			const dir = path.trim() && resolve(path.trim());
			if (dir && !(existsSync(dir) && statSync(dir).isDirectory())) throw new Error(`Not a folder on this PC: ${dir}`);
			settings.set('watchDir', dir);
		},
		/** Videos in the watched folder, with whether a post already uses each. */
		watched() {
			const used = new Set(posts.mediaPaths());
			return media.watched().map((file) => ({ ...file, scheduled: used.has(file.path) }));
		},
	};
}
