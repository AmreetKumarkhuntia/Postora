import { app } from '#lib/server/app.ts';
import { handleMcp } from '#lib/server/mcp.ts';
import type { RequestHandler } from './$types';

/** MCP endpoint (Streamable HTTP): `claude mcp add --transport http postora http://localhost:4310/mcp`. */
export const POST: RequestHandler = ({ request }) => handleMcp(app().service, app().media, request);
