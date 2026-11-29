import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { version } from '../../../package.json';
import type { Post } from './core/types';
import type { Media } from './media/types';
import type { Service } from './service/types';

const iso = (ms: number) => new Date(ms).toISOString();
const time = z.iso.datetime({ offset: true }).describe('ISO 8601 time with offset, e.g. "2026-12-01T18:00:00+05:30".');
const postId = z.number().int().describe('post_id from posts_list or posts_schedule.');
const QUEUE = '`queue` is "staging" while the user holds the queue in the dashboard: nothing is published until they switch back to "publishing".';

/** A post as an agent sees it: snake_case and ISO times, like sociocon's tools. */
const view = (post: Post) => ({
	post_id: post.id,
	account_id: post.accountId,
	platform: post.platform,
	file_path: post.mediaPath,
	title: post.title,
	caption: post.caption,
	scheduled_at: iso(post.scheduledAt),
	status: post.status,
	failed_tries: post.attempts,
	next_try_at: post.status === 'pending' && post.attempts > 0 ? iso(post.nextAttemptAt) : undefined,
	error: post.error ?? undefined,
	url: post.resultUrl ?? undefined,
	posted_at: post.postedAt === null ? undefined : iso(post.postedAt),
});

/** Every tool is one Service call, so agents and the dashboard follow the same rules. */
export function createMcpServer(service: Service, media: Media): McpServer {
	const server = new McpServer({ name: 'postora', version });

	function tool<S extends z.ZodRawShape>(name: string, description: string, input: S, run: (args: z.infer<z.ZodObject<S>>) => unknown, destructive = false) {
		const callback = async (args: z.infer<z.ZodObject<S>>) => {
			try {
				return { content: [{ type: 'text', text: JSON.stringify((await run(args)) ?? { ok: true }, null, 2) }] };
			} catch (error) {
				return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }] };
			}
		};
		// The SDK cannot infer the callback type through a generic shape; `input` is what validates.
		server.registerTool(name, { description, inputSchema: input, annotations: { destructiveHint: destructive } }, callback as never);
	}

	tool(
		'accounts_list',
		'Connected YouTube and Instagram accounts. Use an id as account_ids in posts_schedule. ' +
			'An account whose `login` is not "ok" cannot post until the user reconnects it in Postora; you cannot do that for them.',
		{},
		() => {
			const broken = new Set(service.brokenLogins().map((login) => login.accountId));
			return service.accounts().map((account) => ({ ...account, login: broken.has(account.id) ? 'not working' : 'ok' }));
		},
	);

	tool('media_list', 'Videos in the watched folder on this PC, newest first, and whether each is already scheduled.', {}, () =>
		service.watched().map((file) => ({ file_path: file.path, size_bytes: file.size, modified_at: iso(file.modifiedAt), scheduled: file.scheduled })),
	);

	tool(
		'posts_list',
		`The queue: upcoming posts (pending or publishing), failed posts that need a look, and the latest posted ones with their links. ${QUEUE}`,
		{ show: z.enum(['upcoming', 'failed', 'posted', 'all']).default('all') },
		({ show }) => {
			const { upcoming, failed, posted } = service.overview();
			const lists = { upcoming: upcoming.map(view), failed: failed.map(view), posted: posted.map(view) };
			return { queue: service.mode(), ...(show === 'all' ? lists : { [show]: lists[show] }) };
		},
	);

	tool(
		'posts_schedule',
		'Schedules one local video as a YouTube Short and/or Instagram Reel: one post per account. Postora publishes it at scheduled_at, ' +
			`or right away when scheduled_at is omitted or in the past. Publishing is public. ${QUEUE}`,
		{
			file_path: z.string().describe('Absolute path of a .mp4, .mov or .m4v on this PC. Vertical, up to 3 minutes for a Short.'),
			account_ids: z.array(z.string()).min(1).describe('Account ids from accounts_list.'),
			title: z.string().default('').describe('YouTube title (required for YouTube accounts, max 100 characters). Ignored by Instagram.'),
			caption: z.string().default('').describe('Reel caption (max 2200) and YouTube description (max 5000).'),
			scheduled_at: time.optional(),
		},
		(args) => {
			const posts = service.schedule({
				videos: [{ mediaPath: media.fromPath(args.file_path), title: args.title }],
				accountIds: args.account_ids,
				caption: args.caption,
				firstAt: args.scheduled_at ? Date.parse(args.scheduled_at) : Date.now(),
				everyMs: 0,
			});
			return { queue: service.mode(), posts: posts.map(view) };
		},
	);

	tool(
		'posts_update',
		'Changes the title, caption or time of a post that has not gone out. A failed post is queued again.',
		{ post_id: postId, title: z.string().optional(), caption: z.string().optional(), scheduled_at: time.optional() },
		(args) => view(service.update(args.post_id, { title: args.title, caption: args.caption, scheduledAt: args.scheduled_at ? Date.parse(args.scheduled_at) : undefined })),
	);

	tool('posts_run_now', `Publishes a pending post now instead of at its time, or retries a failed post. ${QUEUE}`, { post_id: postId }, (args) => ({
		queue: service.mode(),
		...view(service.runNow(args.post_id)),
	}));

	tool('posts_delete', 'Removes a post from the queue or from the history. It does not delete anything already published.', { post_id: postId }, (args) => service.remove(args.post_id), true);

	return server;
}

/** Stateless: a fresh server per request, plain JSON back. */
export async function handleMcp(service: Service, media: Media, request: Request): Promise<Response> {
	const server = createMcpServer(service, media);
	const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
	await server.connect(transport);
	return transport.handleRequest(request);
}

/** The tools exactly as an MCP client is told about them, so the help page can never drift from what agents see. */
export async function listTools(service: Service, media: Media): Promise<{ name: string; description: string }[]> {
	const request = new Request('http://localhost/mcp', {
		method: 'POST',
		headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
		body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
	});
	const reply: { result: { tools: { name: string; description?: string }[] } } = await (await handleMcp(service, media, request)).json();
	return reply.result.tools.map((tool) => ({ name: tool.name, description: tool.description ?? '' }));
}
