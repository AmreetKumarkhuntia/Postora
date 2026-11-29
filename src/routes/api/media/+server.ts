import { createReadStream, createWriteStream, rmSync, statSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { error, json } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import { parseRange } from '#lib/server/media/range.ts';
import type { RequestHandler } from './$types';

const TYPES: Record<string, string> = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime' };

/** Stores one uploaded video. The body is streamed to disk, never held in memory. */
export const PUT: RequestHandler = async ({ request, url }) => {
	if (!request.body) error(400, 'Send the video as the request body.');
	let path: string;
	try {
		path = app().media.newUploadPath(url.searchParams.get('name') ?? '');
	} catch (e) {
		error(400, e instanceof Error ? e.message : String(e));
	}
	try {
		await pipeline(Readable.fromWeb(request.body as ReadableStream), createWriteStream(path));
	} catch (e) {
		rmSync(path, { force: true });
		throw e;
	}
	return json({ name: basename(path) });
};

/** Streams a video so the window can make a thumbnail: a post's own file, or one in the watched folder. Never a path. */
export const GET: RequestHandler = ({ request, url }) => {
	const { service, media } = app();
	const post = url.searchParams.get('post');
	let path: string;
	try {
		path = post === null ? media.fromBrowser('folder', url.searchParams.get('folder') ?? '') : service.postMedia(Number(post));
	} catch (e) {
		error(404, e instanceof Error ? e.message : String(e));
	}
	const size = statSync(path).size;
	const headers = { 'content-type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream', 'accept-ranges': 'bytes' };
	const range = parseRange(request.headers.get('range'), size);
	if (range === 'unsatisfiable') return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${size}` } });
	if (size === 0) return new Response(null, { headers });

	const { start, end } = range ?? { start: 0, end: size - 1 };
	const body = Readable.toWeb(createReadStream(path, { start, end })) as unknown as BodyInit;
	return new Response(body, {
		status: range ? 206 : 200,
		headers: { ...headers, 'content-length': String(end - start + 1), ...(range && { 'content-range': `bytes ${start}-${end}/${size}` }) },
	});
};
