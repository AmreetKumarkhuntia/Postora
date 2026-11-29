import type { Post, PostChanges, Publisher } from '../core/types';
import type { Media, MediaFile } from '../media/types';
import type { Account, Accounts } from '../platforms/types';
import type { PostStore, Settings } from '../store/types';

/** "staging" holds the whole queue; "publishing" lets it run. */
export type Mode = 'publishing' | 'staging';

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
	/** When the first video goes out. */
	firstAt: number;
	/** Gap between one video and the next. */
	everyMs: number;
}

export interface Overview {
	/** Pending or publishing. */
	upcoming: Post[];
	failed: Post[];
	posted: Post[];
}

export interface ExpiringLogin {
	label: string;
	expiresAt: number;
	expired: boolean;
}

/** A connected account whose login has stopped working. */
export interface BrokenLogin {
	accountId: string;
	label: string;
	platform: string;
}

export interface WatchedFile extends MediaFile {
	/** A post already uses this file. */
	scheduled: boolean;
}

/**
 * Everything a front end may do. The dashboard and the MCP tools both call this and nothing below it.
 * Methods throw an Error whose message can be shown to the user as is.
 */
export interface Service {
	overview(): Overview;
	platforms(): string[];
	accounts(): Account[];
	/** Runs the login, then queues again whatever had failed for the accounts it brought back. */
	connect(platform: string): Promise<Account[]>;
	disconnect(id: string): Promise<void>;
	/** Logins that end within a week, or before a post scheduled on them. */
	expiring(): ExpiringLogin[];
	/** Logins that have stopped working, as last seen by a post or a check. */
	brokenLogins(): BrokenLogin[];
	checkLogins(): Promise<void>;
	/** One post per video per account; video i goes out at firstAt + i × everyMs. Stores nothing unless all are valid. */
	schedule(input: ScheduleInput): Post[];
	/** Edits a post that has not gone out; a failed one is queued again. */
	update(id: number, changes: Partial<PostChanges>): Post;
	/** Makes a post due now, or retries a failed one. */
	runNow(id: number): Post;
	remove(id: number): void;
	/** The video file of a post, while it still exists. */
	postMedia(id: number): string;
	mode(): Mode;
	/** Kept across restarts. */
	setMode(mode: Mode): void;
	watchDir(): string;
	/** An empty path turns the watched folder off. */
	setWatchDir(path: string): void;
	watched(): WatchedFile[];
}
