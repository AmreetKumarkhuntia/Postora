import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { app } from '#lib/server/app.ts';

/** Runs once when the server starts: from here on the queue is worked, whether or not a browser is open. */
export const init: ServerInit = () => {
	// The build runs the app to analyse it; that must never touch the queue.
	if (!building) app().scheduler.start();
};

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Postora has no login, so it only answers requests addressed to this PC (stops DNS-rebinding pages). */
export const handle: Handle = ({ event, resolve }) => {
	const host = event.request.headers.get('host') ?? '';
	if (!URL.canParse(`http://${host}`) || !LOCAL.has(new URL(`http://${host}`).hostname)) return new Response('Postora only answers on localhost.', { status: 403 });
	return resolve(event);
};
