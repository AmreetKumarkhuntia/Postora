import { app } from '#lib/server/app.ts';
import { listTools } from '#lib/server/mcp.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => ({
	mcpUrl: `${url.origin}/mcp`,
	tools: await listTools(app().service, app().media),
});
