export type Status = 'pending' | 'publishing' | 'posted' | 'failed';

/** One video going to one account. */
export interface Post {
	id: number;
	/** sociocon account id, e.g. "youtube:UCabc". */
	accountId: string;
	platform: string;
	/** Absolute path on this machine. */
	mediaPath: string;
	/** YouTube title; unused on Instagram. */
	title: string;
	/** Reel caption, or YouTube description. */
	caption: string;
	scheduledAt: number;
	status: Status;
	/** Failed tries so far. */
	attempts: number;
	/** scheduledAt at first, pushed back by each retry. */
	nextAttemptAt: number;
	/** Time of the first try. Never reset: it is where "did this already go out?" starts looking. */
	startedAt: number | null;
	error: string | null;
	resultId: string | null;
	resultUrl: string | null;
	postedAt: number | null;
	createdAt: number;
}

export type NewPost = Pick<Post, 'accountId' | 'platform' | 'mediaPath' | 'title' | 'caption' | 'scheduledAt'>;
export type PostChanges = Pick<Post, 'title' | 'caption' | 'scheduledAt'>;
export type PostText = Pick<Post, 'title' | 'caption'>;

export interface Published {
	id: string;
	url?: string;
}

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

/** One platform. */
export interface Publisher {
	/** Why the platform would refuse this text, if it would. */
	check(text: PostText): string | undefined;
	publish(post: Post): Promise<Published>;
	/** The post on the platform if it is already live, so a retry never posts twice. */
	findPublished(post: Post): Promise<Published | undefined>;
}

export interface SchedulerDeps {
	queue: PostQueue;
	publisher(platform: string): Publisher | undefined;
	/** While this returns true nothing is published and the queue is left as it is. */
	paused?: () => boolean;
	now?: () => number;
	retryDelaysMs?: number[];
	onPosted?: (post: Post) => void;
	log?: (message: string, error?: unknown) => void;
}

export interface SchedulerStatus {
	lastTickAt: number;
	busy: boolean;
}

export interface Scheduler {
	/** Works the queue once. A call during a run joins that run, which re-reads the queue after every post. */
	tick(): Promise<void>;
	start(intervalMs?: number): void;
	stop(): void;
	status(): SchedulerStatus;
}
