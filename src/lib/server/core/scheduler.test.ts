import { describe, expect, it } from 'vitest';
import { openStore } from '../store/sqlite';
import { createScheduler, RETRY_DELAYS_MS } from './scheduler';
import { PermanentError, type Post, type Published, type Publisher } from './types';

const MINUTE = 60_000;

/** A real store in memory, a scripted platform and a clock the test moves by hand. */
function setup(publish: (post: Post) => Promise<Published> = async (post) => ({ id: `live-${post.id}` })) {
	const { posts } = openStore(':memory:');
	const clock = { now: 1_000 * MINUTE };
	const published: string[] = [];
	const live = new Map<number, Published>();
	const platform: Publisher = {
		check: () => undefined,
		async publish(post) {
			const result = await publish(post);
			published.push(post.title);
			return result;
		},
		findPublished: async (post) => live.get(post.id),
	};
	const scheduler = createScheduler({ queue: posts, publisher: (name) => (name === 'youtube' ? platform : undefined), now: () => clock.now, log: () => {} });
	const add = (title: string, minutesFromNow: number, platformName = 'youtube') =>
		posts.create({ accountId: 'youtube:1', platform: platformName, mediaPath: `/v/${title}.mp4`, title, caption: '', scheduledAt: clock.now + minutesFromNow * MINUTE }, clock.now);
	return { posts, clock, published, live, scheduler, add };
}

describe('scheduler', () => {
	it('posts everything overdue, oldest first, and leaves future posts alone', async () => {
		const { posts, published, scheduler, add } = setup();
		add('missed yesterday', -1440);
		const later = add('later', 30);
		add('missed last week', -10080);
		add('due now', 0);

		await scheduler.tick();

		expect(published).toEqual(['missed last week', 'missed yesterday', 'due now']);
		expect(posts.get(later.id)!.status).toBe('pending');
		expect(posts.posted(10).map((post) => post.resultId)).toHaveLength(3);
	});

	it('retries with growing waits, then gives up and keeps the error', async () => {
		const { posts, clock, scheduler, add } = setup(async () => {
			throw new Error('network down');
		});
		const post = add('flaky', 0);

		for (const delay of RETRY_DELAYS_MS) {
			await scheduler.tick();
			const waiting = posts.get(post.id)!;
			expect(waiting.status).toBe('pending');
			expect(waiting.nextAttemptAt).toBe(clock.now + delay);

			clock.now += delay - 1;
			await scheduler.tick(); // not due yet: nothing happens
			expect(posts.get(post.id)!.attempts).toBe(waiting.attempts);
			clock.now += 1;
		}
		await scheduler.tick();

		expect(posts.get(post.id)).toMatchObject({ status: 'failed', attempts: RETRY_DELAYS_MS.length + 1, error: 'network down' });
	});

	it('fails at once when a retry cannot help', async () => {
		const { posts, scheduler, add } = setup(async () => {
			throw new PermanentError('The video file is gone');
		});
		const missingFile = add('gone', 0);
		const unknownPlatform = add('elsewhere', 0, 'tiktok');

		await scheduler.tick();

		expect(posts.get(missingFile.id)).toMatchObject({ status: 'failed', attempts: 1, error: 'The video file is gone' });
		expect(posts.get(unknownPlatform.id)!.status).toBe('failed');
	});

	it('does not post twice when the app stopped after the platform took the post', async () => {
		const { posts, clock, published, live, scheduler, add } = setup();
		const post = add('interrupted', 0);
		posts.markPublishing(post.id, clock.now); // the previous run died here
		live.set(post.id, { id: 'already-live', url: 'https://example.test/1' });

		await scheduler.tick(); // sees the interrupted post and queues one retry
		expect(posts.get(post.id)).toMatchObject({ status: 'pending', attempts: 1 });
		clock.now += RETRY_DELAYS_MS[0]!;
		await scheduler.tick();

		expect(published).toEqual([]);
		expect(posts.get(post.id)).toMatchObject({ status: 'posted', resultId: 'already-live', resultUrl: 'https://example.test/1' });
	});

	it('posts again, once, when the interrupted post never reached the platform', async () => {
		const { posts, clock, published, scheduler, add } = setup();
		const post = add('interrupted', 0);
		posts.markPublishing(post.id, clock.now);

		await scheduler.tick();
		clock.now += RETRY_DELAYS_MS[0]!;
		await scheduler.tick();
		await scheduler.tick();

		expect(published).toEqual(['interrupted']);
		expect(posts.get(post.id)!.status).toBe('posted');
	});

	it('picks up a post added while a run is in progress', async () => {
		let release!: () => void;
		const gate = new Promise<void>((resolve) => (release = resolve));
		const { published, scheduler, add } = setup(async (post) => {
			if (post.title === 'first') await gate;
			return { id: `live-${post.id}` };
		});
		add('first', 0);

		const run = scheduler.tick();
		add('second', 0);
		expect(scheduler.tick()).toBe(run); // joins the run instead of starting a second one
		release();
		await run;

		expect(published).toEqual(['first', 'second']);
	});
});
