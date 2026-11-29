import { app } from '#lib/server/app.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({
	scheduler: app().scheduler.status(),
	dryRun: app().dryRun,
	expiring: app().service.expiring(),
});
