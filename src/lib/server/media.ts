import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

const VIDEO = /\.(mp4|mov|m4v)$/i;
const UPLOAD_PREFIX = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}-/;
const DAY_MS = 24 * 60 * 60_000;

export interface MediaFile {
	name: string;
	path: string;
	size: number;
	modifiedAt: number;
}

export type MediaSource = 'upload' | 'folder';
export type Media = ReturnType<typeof createMedia>;

/** File name to show for a media path: uploads lose the id Postora put in front. */
export const displayName = (path: string) => basename(path).replace(UPLOAD_PREFIX, '');

/**
 * The two places videos come from: Postora's own upload folder and the folder the user watches.
 * `watchDir` is read on every call, so a changed setting applies at once.
 */
export function createMedia(uploadDir: string, watchDir: () => string | undefined) {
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
		/** Where a new upload called `name` goes. Only the file name is kept, so a name can never point elsewhere. */
		newUploadPath(name: string): string {
			const safe = basename(name).replace(/[^\w.\- ]+/g, '_');
			if (!VIDEO.test(safe)) throw new Error('Only .mp4, .mov and .m4v videos can be scheduled.');
			return join(uploadDir, `${randomUUID()}-${safe}`);
		},

		/** Videos in the watched folder, newest first. Empty when no folder is set or it is unreachable. */
		watched(): MediaFile[] {
			const dir = watchDir();
			if (!dir) return [];
			try {
				return list(dir);
			} catch {
				return [];
			}
		},

		/** The file a browser means by (source, name). Always inside one of the two folders. */
		fromBrowser(source: MediaSource, name: string): string {
			const dir = source === 'upload' ? uploadDir : watchDir();
			const path = dir && join(dir, basename(name));
			if (!path || !VIDEO.test(path) || !existsSync(path)) throw new Error(`Video not found: ${name}`);
			return path;
		},

		/** A file named by absolute path (a local agent over MCP can read the disk anyway). */
		fromPath(path: string): string {
			if (!isAbsolute(path)) throw new Error(`Pass an absolute path, got: ${path}`);
			if (!VIDEO.test(path)) throw new Error('Only .mp4, .mov and .m4v videos can be scheduled.');
			if (!existsSync(path) || !statSync(path).isFile()) throw new Error(`Video not found: ${path}`);
			return resolve(path);
		},

		/** Deletes Postora's own copy. Never touches a file outside the upload folder. */
		removeUpload(path: string): void {
			if (isUpload(path)) rmSync(path, { force: true });
		},

		/** Removes uploads older than a day that no post refers to (a tab closed before scheduling). */
		sweep(referenced: string[], now: number): void {
			const keep = new Set(referenced.map((path) => resolve(path)));
			for (const file of list(uploadDir)) {
				if (!keep.has(resolve(file.path)) && now - file.modifiedAt > DAY_MS) rmSync(file.path, { force: true });
			}
		},
	};
}
