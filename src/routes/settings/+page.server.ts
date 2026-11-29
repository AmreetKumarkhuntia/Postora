import { fail } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => ({
	accounts: app().service.accounts(),
	platforms: app().service.platforms(),
	watchDir: app().service.watchDir(),
	watchedCount: app().service.watched().length,
	mcpUrl: `${url.origin}/mcp`,
});

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const actions: Actions = {
	/** Opens the platform's login in the browser of this PC and waits for it (up to 5 minutes). */
	connect: async ({ request }) => {
		const platform = String((await request.formData()).get('platform'));
		try {
			const connected = await app().service.connect(platform);
			return { connected: connected.map((account) => account.label) };
		} catch (e) {
			return fail(400, { error: message(e) });
		}
	},
	disconnect: async ({ request }) => {
		const id = String((await request.formData()).get('id'));
		try {
			await app().service.disconnect(id);
		} catch (e) {
			return fail(400, { error: `The account was removed here, but revoking it failed: ${message(e)}` });
		}
	},
	watchDir: async ({ request }) => {
		const path = String((await request.formData()).get('watchDir') ?? '');
		try {
			app().service.setWatchDir(path);
		} catch (e) {
			return fail(400, { error: message(e) });
		}
	},
};
