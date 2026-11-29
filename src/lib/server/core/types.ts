/** Shared vocabulary. Nothing here knows about SQLite, sociocon, SvelteKit or MCP. */

export type Status = 'pending' | 'publishing' | 'posted' | 'failed';

/** One video going to one account. */
export interface Post {
	id: number;
	/** sociocon account id, e.g. "youtube:UCabc". */
	accountId: string;
	platform: string;
	/** Absolute path of the video on this machine. */
	mediaPath: string;
	/** YouTube title. Unused on Instagram. */
	title: string;
	/** Reel caption, or YouTube description. */
	caption: string;
	/** Epoch ms the user asked for. */
	scheduledAt: number;
	status: Status;
	/** Failed tries so far. */
	attempts: number;
	/** Epoch ms of the next try: scheduledAt at first, later pushed back by retries. */
	nextAttemptAt: number;
	/** Epoch ms of the very first try. Never reset, so "did it already go out?" has a starting point. */
	startedAt: number | null;
	error: string | null;
	resultId: string | null;
	resultUrl: string | null;
	postedAt: number | null;
	createdAt: number;
}

export interface Published {
	id: string;
	url?: string;
}

/** An error no retry can fix (missing file, invalid input). The scheduler fails the post at once. */
export class PermanentError extends Error {}

/** What the scheduler needs from storage. */
export interface PostQueue {
	/** Posts left in "publishing". */
	interrupted(): Post[];
	/** The oldest pending post whose next try is due. */
	nextDue(now: number): Post | undefined;
	markPublishing(id: number, now: number): void;
	markPosted(id: number, result: Published, now: number): void;
	markPending(id: number, attempts: number, nextAttemptAt: number, error: string): void;
	markFailed(id: number, attempts: number, error: string): void;
}

/** One platform: how a post is checked, published and looked up. The scheduler uses the last two. */
export interface Publisher {
	/** Why the platform would refuse this text, before anything is stored. Undefined when it is fine. */
	check(text: Pick<Post, 'title' | 'caption'>): string | undefined;
	publish(post: Post): Promise<Published>;
	/** The post on the platform if it is already live, so a retry never posts twice. */
	findPublished(post: Post): Promise<Published | undefined>;
}

export interface NewPost {
	accountId: string;
	platform: string;
	mediaPath: string;
	title: string;
	caption: string;
	scheduledAt: number;
}

export type PostChanges = Pick<Post, 'title' | 'caption' | 'scheduledAt'>;

/** Storage as the rest of the app sees it. */
export interface PostStore extends PostQueue {
	/** Everything not posted yet, oldest first. */
	open(): Post[];
	/** Latest posted, newest first. */
	posted(limit: number): Post[];
	get(id: number): Post | undefined;
	create(post: NewPost, now: number): Post;
	/** Edits a pending or failed post and arms it again. False if it cannot be edited. */
	update(id: number, changes: PostChanges): boolean;
	/** Makes a pending or failed post due now with a fresh set of retries. */
	runNow(id: number, now: number): boolean;
	/** Deletes unless it is publishing right now. */
	remove(id: number): boolean;
	/** True while a post that is not posted yet still needs this file. */
	mediaInUse(mediaPath: string): boolean;
	/** Every file any post refers to. */
	mediaPaths(): string[];
}

export interface Settings {
	get(key: string): string | undefined;
	set(key: string, value: string): void;
}

export interface Account {
	id: string;
	platform: string;
	label: string;
	/** Set when the login cannot renew itself (Instagram, about 60 days). */
	expiresAt?: string;
}

/** Connected accounts, whoever keeps them. */
export interface Accounts {
	platforms: string[];
	list(): Account[];
	/** Runs the platform's login in the browser of this machine. */
	connect(platform: string): Promise<Account[]>;
	disconnect(id: string): Promise<void>;
}
