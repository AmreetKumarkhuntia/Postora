import { PermanentError } from './errors';
import type { Post, Scheduler, SchedulerDeps } from './types';

/** Wait before retry 1, 2, … One more failure after the last wait marks the post failed. */
export const RETRY_DELAYS_MS = [1, 5, 30, 120, 360].map((minutes) => minutes * 60_000);

/** Posts whatever is due, one at a time, oldest first. Posts missed while the app was down are simply due. */
export function createScheduler(deps: SchedulerDeps): Scheduler {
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
		if (deps.paused?.()) return;
		// One post at a time and nothing is in flight here, so "publishing" means the app stopped mid-post.
		for (const post of queue.interrupted()) retryLater(post, new Error('Postora stopped while this post was publishing.'));
		for (let post = queue.nextDue(now()); post && !deps.paused?.(); post = queue.nextDue(now())) await attempt(post);
	}

	function tick(): Promise<void> {
		running ??= run()
			.catch((error) => log('tick failed', error))
			.finally(() => (running = undefined));
		return running;
	}

	return {
		tick,
		start(intervalMs = 30_000) {
			timer ??= setInterval(() => void tick(), intervalMs);
			void tick();
		},
		stop() {
			clearInterval(timer);
			timer = undefined;
		},
		status: () => ({ lastTickAt, busy: running !== undefined }),
	};
}
