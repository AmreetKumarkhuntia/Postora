import type { Post } from './server/core/types.ts';

/** A post as the pages get it. */
export type PostView = Post & {
	/** File name to show. */
	file: string;
	/** The video is still on disk, so a thumbnail can be made from it. */
	hasMedia: boolean;
};

export interface WatchedVideo {
	name: string;
	path: string;
	size: number;
	scheduled: boolean;
}
