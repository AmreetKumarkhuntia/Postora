import type { NewPost, Post, PostChanges, PostQueue } from '../core/types';

export interface PostStore extends PostQueue {
	/** Everything not posted yet, oldest first. */
	open(): Post[];
	/** Latest posted, newest first. */
	posted(limit: number): Post[];
	get(id: number): Post | undefined;
	create(post: NewPost, now: number): Post;
	/** Edits a pending or failed post and arms it again. False when it can no longer be edited. */
	update(id: number, changes: PostChanges): boolean;
	/** Makes a pending or failed post due now, with a fresh set of retries. */
	runNow(id: number, now: number): boolean;
	/** Queues every failed post of an account again, due now. Returns how many. */
	retryFailed(accountId: string, now: number): number;
	/** False when the post is publishing right now. */
	remove(id: number): boolean;
	/** True while a post that has not gone out still needs this file. */
	mediaInUse(mediaPath: string): boolean;
	mediaPaths(): string[];
}

export interface Settings {
	get(key: string): string | undefined;
	set(key: string, value: string): void;
}

export interface Store {
	posts: PostStore;
	settings: Settings;
	close(): void;
}
