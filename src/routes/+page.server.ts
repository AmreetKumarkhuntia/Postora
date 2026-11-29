import { fail } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import type { Post } from '#lib/server/core/types.ts';
import { displayName } from '#lib/server/media/media.ts';
import type { MediaSource } from '#lib/server/media/types.ts';
import type { Mode } from '#lib/server/service/types.ts';
import type { Actions, PageServerLoad } from './$types';

const UNIT_MS = { minutes: 60_000, hours: 3_600_000, days: 86_400_000 };

const withFile = (post: Post) => ({ ...post, file: displayName(post.mediaPath) });

export const load: PageServerLoad = () => {
	const { service } = app();
	const { upcoming, failed, posted } = service.overview();
	return {
		upcoming: upcoming.map(withFile),
		failed: failed.map(withFile),
		posted: posted.map(withFile),
		accounts: service.accounts(),
		watchDir: service.watchDir(),
		watched: service.watched().map(({ name, size, scheduled }) => ({ name, size, scheduled })),
		now: Date.now(),
	};
};

function act(run: () => unknown) {
	try {
		run();
	} catch (e) {
		return fail(400, { error: e instanceof Error ? e.message : String(e) });
	}
}

// shortcut: a datetime-local value is read in the server's time zone, which is right while the
// dashboard is opened on the same PC; send epoch ms from the browser if it is ever opened elsewhere.
const localTime = (value: FormDataEntryValue | null) => new Date(String(value ?? '')).getTime();

/** Only a source and a file name ever come from the browser, never a path. */
function pickedVideos(raw: FormDataEntryValue | null): { mediaPath: string; title: string }[] {
	const items: unknown = JSON.parse(String(raw ?? '[]'));
	if (!Array.isArray(items)) throw new Error('Pick at least one video.');
	return items.map((item: { source?: unknown; name?: unknown; title?: unknown }) => {
		const source: MediaSource = item.source === 'folder' ? 'folder' : 'upload';
		return { mediaPath: app().media.fromBrowser(source, String(item.name ?? '')), title: String(item.title ?? '') };
	});
}

export const actions: Actions = {
	schedule: async ({ request }) => {
		const form = await request.formData();
		const unit = String(form.get('unit'));
		return act(() =>
			app().service.schedule({
				videos: pickedVideos(form.get('items')),
				accountIds: form.getAll('accountIds').map(String),
				caption: String(form.get('caption') ?? ''),
				firstAt: localTime(form.get('firstAt')),
				everyMs: Number(form.get('every')) * (Object.hasOwn(UNIT_MS, unit) ? UNIT_MS[unit as keyof typeof UNIT_MS] : NaN),
			}),
		);
	},
	update: async ({ request }) => {
		const form = await request.formData();
		return act(() =>
			app().service.update(Number(form.get('id')), {
				title: String(form.get('title') ?? ''),
				caption: String(form.get('caption') ?? ''),
				scheduledAt: localTime(form.get('scheduledAt')),
			}),
		);
	},
	runNow: async ({ request }) => {
		const form = await request.formData();
		return act(() => app().service.runNow(Number(form.get('id'))));
	},
	remove: async ({ request }) => {
		const form = await request.formData();
		return act(() => app().service.remove(Number(form.get('id'))));
	},
	mode: async ({ request }) => {
		const form = await request.formData();
		return act(() => app().service.setMode(String(form.get('mode')) as Mode));
	},
};
