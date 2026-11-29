import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Post } from '../core/types';
import type { PostStore, Settings, Store } from './types';

// Columns are named like the Post fields, so rows are Posts without a mapping step.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS posts (
	id INTEGER PRIMARY KEY,
	accountId TEXT NOT NULL,
	platform TEXT NOT NULL,
	mediaPath TEXT NOT NULL,
	title TEXT NOT NULL,
	caption TEXT NOT NULL,
	scheduledAt INTEGER NOT NULL,
	status TEXT NOT NULL DEFAULT 'pending',
	attempts INTEGER NOT NULL DEFAULT 0,
	nextAttemptAt INTEGER NOT NULL,
	startedAt INTEGER,
	error TEXT,
	resultId TEXT,
	resultUrl TEXT,
	postedAt INTEGER,
	createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS posts_due ON posts (status, nextAttemptAt);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

/** `path` is a file, or ":memory:" in tests. */
export function openStore(path: string): Store {
	const db = new DatabaseSync(path);
	try {
		// Takes and keeps the file lock: a second Postora on the same data stops here instead of posting everything twice.
		db.exec('PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE; COMMIT;');
	} catch (error) {
		db.close();
		throw new Error(`Postora is already running on ${path} (the database is locked).`, { cause: error });
	}
	db.exec(SCHEMA);

	const all = (sql: string, ...params: SQLInputValue[]) => db.prepare(sql).all(...params) as unknown as Post[];
	const one = (sql: string, ...params: SQLInputValue[]) => db.prepare(sql).get(...params) as unknown as Post | undefined;
	const changed = (sql: string, ...params: SQLInputValue[]) => db.prepare(sql).run(...params).changes > 0;

	const posts: PostStore = {
		interrupted: () => all(`SELECT * FROM posts WHERE status = 'publishing' ORDER BY scheduledAt, id`),
		nextDue: (now) => one(`SELECT * FROM posts WHERE status = 'pending' AND nextAttemptAt <= ? ORDER BY scheduledAt, id LIMIT 1`, now),
		markPublishing: (id, now) => void changed(`UPDATE posts SET status = 'publishing', startedAt = COALESCE(startedAt, ?) WHERE id = ?`, now, id),
		markPosted: (id, result, now) =>
			void changed(
				`UPDATE posts SET status = 'posted', resultId = ?, resultUrl = ?, postedAt = ?, error = NULL WHERE id = ?`,
				result.id,
				result.url ?? null,
				now,
				id,
			),
		markPending: (id, attempts, nextAttemptAt, error) =>
			void changed(`UPDATE posts SET status = 'pending', attempts = ?, nextAttemptAt = ?, error = ? WHERE id = ?`, attempts, nextAttemptAt, error, id),
		markFailed: (id, attempts, error) => void changed(`UPDATE posts SET status = 'failed', attempts = ?, error = ? WHERE id = ?`, attempts, error, id),

		open: () => all(`SELECT * FROM posts WHERE status != 'posted' ORDER BY scheduledAt, id`),
		posted: (limit) => all(`SELECT * FROM posts WHERE status = 'posted' ORDER BY postedAt DESC, id DESC LIMIT ?`, limit),
		get: (id) => one(`SELECT * FROM posts WHERE id = ?`, id),
		create: (post, now) =>
			one(
				`INSERT INTO posts (accountId, platform, mediaPath, title, caption, scheduledAt, nextAttemptAt, createdAt)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
				post.accountId,
				post.platform,
				post.mediaPath,
				post.title,
				post.caption,
				post.scheduledAt,
				post.scheduledAt,
				now,
			)!,
		update: (id, changes) =>
			changed(
				`UPDATE posts SET title = ?, caption = ?, scheduledAt = ?, nextAttemptAt = ?, status = 'pending', attempts = 0, error = NULL
				 WHERE id = ? AND status IN ('pending', 'failed')`,
				changes.title,
				changes.caption,
				changes.scheduledAt,
				changes.scheduledAt,
				id,
			),
		runNow: (id, now) =>
			changed(
				`UPDATE posts SET status = 'pending', attempts = 0, nextAttemptAt = ?, error = NULL WHERE id = ? AND status IN ('pending', 'failed')`,
				now,
				id,
			),
		retryFailed: (accountId, now) =>
			Number(
				db
					.prepare(`UPDATE posts SET status = 'pending', attempts = 0, nextAttemptAt = ?, error = NULL WHERE status = 'failed' AND accountId = ?`)
					.run(now, accountId).changes,
			),
		remove: (id) => changed(`DELETE FROM posts WHERE id = ? AND status != 'publishing'`, id),
		mediaInUse: (mediaPath) => one(`SELECT * FROM posts WHERE mediaPath = ? AND status != 'posted' LIMIT 1`, mediaPath) !== undefined,
		mediaPaths: () => (db.prepare(`SELECT DISTINCT mediaPath FROM posts`).all() as { mediaPath: string }[]).map((row) => row.mediaPath),
	};

	const settings: Settings = {
		get: (key) => (db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key) as { value: string } | undefined)?.value,
		set: (key, value) => void db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`).run(key, value),
	};

	return { posts, settings, close: () => db.close() };
}
