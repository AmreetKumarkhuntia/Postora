export type MediaSource = 'upload' | 'folder';

export interface MediaFile {
	name: string;
	path: string;
	size: number;
	modifiedAt: number;
}

/** The two places videos come from: Postora's own upload folder and the folder the user watches. */
export interface Media {
	/** Where a new upload called `name` goes. Only the file name is kept, so a name cannot point elsewhere. */
	newUploadPath(name: string): string;
	/** Videos in the watched folder, newest first. Empty when no folder is set or it is unreachable. */
	watched(): MediaFile[];
	/** The file a browser means by (source, name). Always inside one of the two folders. */
	fromBrowser(source: MediaSource, name: string): string;
	/** A file named by absolute path, as an agent on this PC passes it. */
	fromPath(path: string): string;
	/** Deletes Postora's own copy. Ignores anything outside the upload folder. */
	removeUpload(path: string): void;
	/** Removes uploads older than a day that no post refers to. */
	sweep(referenced: string[], now: number): void;
}
