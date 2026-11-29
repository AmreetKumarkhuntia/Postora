import { fail } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const { service } = app();
	return {
		accounts: service.accounts(),
		platforms: service.platforms(),
		watchDir: service.watchDir(),
		watchedCount: service.watched().length,
		mcpUrl: `${url.origin}/mcp`,
	};
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const actions: Actions = {
	/** Waits for the login in the browser of this PC, up to 5 minutes. */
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
