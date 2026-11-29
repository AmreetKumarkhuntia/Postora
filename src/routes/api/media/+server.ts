import { createWriteStream, rmSync } from 'node:fs';
import { basename } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { error, json } from '@sveltejs/kit';
import { app } from '#lib/server/app.ts';
import type { RequestHandler } from './$types';

/** Stores one uploaded video; the body is streamed to disk, never held in memory. */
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
		rmSync(path, { force: true }); // no half-written video left behind
		throw e;
	}
	return json({ name: basename(path) });
};
