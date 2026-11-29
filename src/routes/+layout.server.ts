import { app } from '#lib/server/app.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => {
	const { scheduler, service, dryRun } = app();
	return { scheduler: scheduler.status(), dryRun, mode: service.mode(), expiring: service.expiring() };
};
