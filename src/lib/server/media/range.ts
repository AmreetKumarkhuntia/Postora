export interface ByteRange {
	start: number;
	end: number;
}

/**
 * The part of a file of `size` bytes that a `Range` header asks for: undefined for the whole file,
 * "unsatisfiable" when it lies outside the file. Only a single range is honoured, which is all a video element sends.
 */
export function parseRange(header: string | null, size: number): ByteRange | 'unsatisfiable' | undefined {
	const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '');
	if (!match || (match[1] === '' && match[2] === '')) return undefined;
	const [first, last] = [match[1]!, match[2]!];
	// "bytes=-500" means the last 500 bytes
	const start = first === '' ? Math.max(0, size - Number(last)) : Number(first);
	const end = first === '' || last === '' ? size - 1 : Math.min(Number(last), size - 1);
	return start > end || start >= size ? 'unsatisfiable' : { start, end };
}
