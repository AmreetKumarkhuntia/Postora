import { PermanentError, type Post, type PostQueue, type Publisher } from './types';

/** Wait before retry 1, 2, … A post that fails once more after the last one is marked failed. */
export const RETRY_DELAYS_MS = [1, 5, 30, 120, 360].map((minutes) => minutes * 60_000);

export interface SchedulerDeps {
	queue: PostQueue;
	/** The publisher for a platform name, if there is one. */
	publisher(platform: string): Publisher | undefined;
	now?: () => number;
	retryDelaysMs?: number[];
	/** Called after a post went out (the app frees its media copy here). */
	onPosted?: (post: Post) => void;
	log?: (message: string, error?: unknown) => void;
}

export type Scheduler = ReturnType<typeof createScheduler>;

/**
 * Posts whatever is due, one post at a time, oldest first.
 * Posts missed while the app was down are simply due, so catching up is the normal path.
 */
export function createScheduler(deps: SchedulerDeps) {
	const { queue } = deps;
	const now = deps.now ?? Date.now;
	const delays = deps.retryDelaysMs ?? RETRY_DELAYS_MS;
	const log = deps.log ?? ((message: string, error?: unknown) => console.error(`[scheduler] ${message}`, error ?? ''));

	let running: Promise<void> | undefined;
	let timer: ReturnType<typeof setInterval> | undefined;
	let lastTickAt = 0;

	function retryLater(post: Post, error: unknown): void {
		const attempts = post.attempts + 1;
		const delay = delays[attempts - 1];
		const message = error instanceof Error ? error.message : String(error);
		if (delay === undefined || error instanceof PermanentError) queue.markFailed(post.id, attempts, message);
		else queue.markPending(post.id, attempts, now() + delay, message);
	}

	async function attempt(post: Post): Promise<void> {
		queue.markPublishing(post.id, now());
		try {
			const publisher = deps.publisher(post.platform);
			if (!publisher) throw new PermanentError(`Postora cannot post to "${post.platform}".`);
			// An earlier try may have gone out although it crashed or threw: look before posting again.
			const earlier = post.startedAt === null ? undefined : await publisher.findPublished(post);
			queue.markPosted(post.id, earlier ?? (await publisher.publish(post)), now());
			deps.onPosted?.(post);
		} catch (error) {
			retryLater(post, error);
		}
	}

	async function run(): Promise<void> {
		lastTickAt = now();
		// One post at a time and nothing is in flight here, so "publishing" means the app stopped mid-post.
		for (const post of queue.interrupted()) retryLater(post, new Error('Postora stopped while this post was publishing.'));
		for (let post = queue.nextDue(now()); post; post = queue.nextDue(now())) await attempt(post);
	}

	/** Runs the queue once. A call during a run joins that run, which re-reads the queue after every post. */
	function tick(): Promise<void> {
		running ??= run()
			.catch((error) => log('tick failed', error))
			.finally(() => (running = undefined));
		return running;
	}

	return {
		tick,
		start(intervalMs = 30_000): void {
			timer ??= setInterval(() => void tick(), intervalMs);
			void tick();
		},
		stop(): void {
			clearInterval(timer);
			timer = undefined;
		},
		status: () => ({ lastTickAt, busy: running !== undefined }),
	};
}
