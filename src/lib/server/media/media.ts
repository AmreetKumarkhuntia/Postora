import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import type { Media, MediaFile } from './types';

const VIDEO = /\.(mp4|mov|m4v)$/i;
const UPLOAD_PREFIX = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}-/;
const DAY_MS = 24 * 60 * 60_000;
const NOT_A_VIDEO = 'Only .mp4, .mov and .m4v videos can be scheduled.';

/** File name to show for a media path: uploads lose the id Postora put in front. */
export const displayName = (path: string) => basename(path).replace(UPLOAD_PREFIX, '');

/** `watchDir` is read on every call, so a changed setting applies at once. */
export function createMedia(uploadDir: string, watchDir: () => string | undefined): Media {
	mkdirSync(uploadDir, { recursive: true });
	const isUpload = (path: string) => resolve(dirname(path)) === resolve(uploadDir);

	function list(dir: string): MediaFile[] {
		return readdirSync(dir, { withFileTypes: true })
			.filter((entry) => entry.isFile() && VIDEO.test(entry.name))
			.map((entry) => {
				const path = join(dir, entry.name);
				const stats = statSync(path);
				return { name: entry.name, path, size: stats.size, modifiedAt: stats.mtimeMs };
			})
			.sort((a, b) => b.modifiedAt - a.modifiedAt);
	}

	return {
		newUploadPath(name) {
			const safe = basename(name).replace(/[^\w.\- ]+/g, '_');
			if (!VIDEO.test(safe)) throw new Error(NOT_A_VIDEO);
			return join(uploadDir, `${randomUUID()}-${safe}`);
		},

		watched() {
			const dir = watchDir();
			if (!dir) return [];
			try {
				return list(dir);
			} catch {
				return [];
			}
		},

		fromBrowser(source, name) {
			const dir = source === 'upload' ? uploadDir : watchDir();
			const path = dir && join(dir, basename(name));
			if (!path || !VIDEO.test(path) || !existsSync(path)) throw new Error(`Video not found: ${name}`);
			return path;
		},

		fromPath(path) {
			if (!isAbsolute(path)) throw new Error(`Pass an absolute path, got: ${path}`);
			if (!VIDEO.test(path)) throw new Error(NOT_A_VIDEO);
			if (!existsSync(path) || !statSync(path).isFile()) throw new Error(`Video not found: ${path}`);
			return resolve(path);
		},

		removeUpload(path) {
			if (isUpload(path)) rmSync(path, { force: true });
		},

		sweep(referenced, now) {
			const keep = new Set(referenced.map((path) => resolve(path)));
			for (const file of list(uploadDir)) {
				if (!keep.has(resolve(file.path)) && now - file.modifiedAt > DAY_MS) rmSync(file.path, { force: true });
			}
		},
	};
}
