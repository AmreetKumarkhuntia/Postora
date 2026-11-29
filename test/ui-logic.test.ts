import { describe, expect, it } from 'vitest';
import { dayKey, monthGrid } from '#lib/calendar.ts';
import { parseRange } from '#lib/server/media/range.ts';

describe('parseRange', () => {
	it('returns the whole file when there is no usable header', () => {
		expect(parseRange(null, 1000)).toBeUndefined();
		expect(parseRange('bytes=-', 1000)).toBeUndefined();
		expect(parseRange('items=0-5', 1000)).toBeUndefined();
		expect(parseRange('bytes=0-5,10-20', 1000)).toBeUndefined();
	});

	it('reads closed, open-ended and suffix ranges', () => {
		expect(parseRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 });
		expect(parseRange('bytes=500-', 1000)).toEqual({ start: 500, end: 999 });
		expect(parseRange('bytes=-200', 1000)).toEqual({ start: 800, end: 999 });
		expect(parseRange('bytes=-5000', 1000)).toEqual({ start: 0, end: 999 });
	});

	it('clamps an end past the file and refuses a start past it', () => {
		expect(parseRange('bytes=900-5000', 1000)).toEqual({ start: 900, end: 999 });
		expect(parseRange('bytes=1000-', 1000)).toBe('unsatisfiable');
		expect(parseRange('bytes=50-10', 1000)).toBe('unsatisfiable');
		expect(parseRange('bytes=0-', 0)).toBe('unsatisfiable');
	});
});

describe('calendar', () => {
	it('shows six whole weeks, Monday first, around the month', () => {
		// 1 November 2026 is a Sunday, so its week starts on Monday 26 October
		const days = monthGrid(2026, 10);

		expect(days).toHaveLength(42);
		expect(dayKey(days[0]!)).toBe('2026-10-26');
		expect(days[0]!.getDay()).toBe(1);
		expect(dayKey(days[6]!)).toBe('2026-11-01');
		expect(dayKey(days[41]!)).toBe('2026-12-06');
		expect(new Set(days.map(dayKey)).size).toBe(42);
	});

	it('starts on the 1st when the month begins on a Monday', () => {
		expect(dayKey(monthGrid(2026, 5)[0]!)).toBe('2026-06-01');
	});

	it('keys a moment by its local day', () => {
		expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
		expect(dayKey(new Date(2026, 0, 6, 0, 0).getTime())).toBe('2026-01-06');
	});
});
