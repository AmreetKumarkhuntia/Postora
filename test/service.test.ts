import { describe, expect, it } from 'vitest';
import type { Publisher } from '#lib/server/core/types.ts';
import type { Media } from '#lib/server/media/types.ts';
import type { Accounts } from '#lib/server/platforms/types.ts';
import { createService } from '#lib/server/service/service.ts';
import { openStore } from '#lib/server/store/sqlite.ts';

const HOUR = 3_600_000;

function setup() {
	const { posts, settings } = openStore(':memory:');
	const accounts: Accounts = {
		platforms: ['youtube', 'instagram'],
		list: () => [
			{ id: 'youtube:1', platform: 'youtube', label: 'Channel' },
			{ id: 'instagram:1', platform: 'instagram', label: '@reels' },
		],
		connect: async () => [],
		disconnect: async () => {},
	};
	const publisher: Publisher = {
		check: ({ title }) => (title === 'bad' ? 'Bad title.' : undefined),
		publish: async () => ({ id: 'x' }),
		findPublished: async () => undefined,
	};
	const removed: string[] = [];
	const media: Media = {
		newUploadPath: (name) => name,
		watched: () => [],
		fromBrowser: (_source, name) => name,
		fromPath: (path) => path,
		removeUpload: (path) => void removed.push(path),
		sweep: () => {},
	};
	const kicks = { count: 0 };
	const service = createService({ posts, settings, accounts, publisher: () => publisher, media, kick: () => void kicks.count++, now: () => 0 });
	return { service, posts, kicks, removed };
}

describe('service', () => {
	it('schedules one post per video per account, spaced by the gap', () => {
		const { service, kicks } = setup();

		const created = service.schedule({
			videos: [
				{ mediaPath: '/a.mp4', title: ' A ' },
				{ mediaPath: '/b.mp4', title: 'B' },
			],
			accountIds: ['youtube:1', 'instagram:1'],
			caption: ' hello ',
			firstAt: 10 * HOUR,
			everyMs: 24 * HOUR,
		});

		expect(created.map((post) => [post.title, post.platform, post.scheduledAt / HOUR, post.caption])).toEqual([
			['A', 'youtube', 10, 'hello'],
			['A', 'instagram', 10, 'hello'],
			['B', 'youtube', 34, 'hello'],
			['B', 'instagram', 34, 'hello'],
		]);
		expect(kicks.count).toBe(1);
	});

	it('stores nothing when any post of a batch is invalid', () => {
		const { service, posts } = setup();
		const batch = { accountIds: ['youtube:1'], caption: '', firstAt: 0, everyMs: 0 };

		expect(() => service.schedule({ ...batch, videos: [{ mediaPath: '/a.mp4', title: 'ok' }, { mediaPath: '/b.mp4', title: 'bad' }] })).toThrow('Bad title.');
		expect(() => service.schedule({ ...batch, videos: [{ mediaPath: '/a.mp4', title: 'ok' }], accountIds: ['youtube:nobody'] })).toThrow('No connected account');
		expect(() => service.schedule({ ...batch, videos: [{ mediaPath: '/a.mp4', title: 'ok' }], firstAt: NaN })).toThrow('valid date');

		expect(posts.open()).toEqual([]);
	});

	it('remembers staging and publishing, and looks at the queue when switched', () => {
		const { service, kicks } = setup();
		expect(service.mode()).toBe('publishing');

		service.setMode('staging');
		expect(service.mode()).toBe('staging');
		service.setMode('publishing');

		expect(service.mode()).toBe('publishing');
		expect(kicks.count).toBe(2);
		expect(() => service.setMode('other' as never)).toThrow('Unknown mode');
	});

	it('frees an uploaded copy only when the last post that needs it is deleted', () => {
		const { service, removed } = setup();
		const [first, second] = service.schedule({ videos: [{ mediaPath: '/a.mp4', title: 'A' }], accountIds: ['youtube:1', 'instagram:1'], caption: '', firstAt: HOUR, everyMs: 0 });

		service.remove(first!.id);
		expect(removed).toEqual([]);
		service.remove(second!.id);
		expect(removed).toEqual(['/a.mp4']);
	});
});
