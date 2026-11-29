import { app } from '#lib/server/app.ts';
import { handleMcp } from '#lib/server/mcp.ts';
import type { RequestHandler } from './$types';

/** MCP over Streamable HTTP: `claude mcp add --transport http postora http://localhost:7496/mcp`. */
export const POST: RequestHandler = ({ request }) => handleMcp(app().service, app().media, request);
