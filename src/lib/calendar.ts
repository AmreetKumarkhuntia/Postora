const WEEKS_SHOWN = 6;

/** "2026-11-30" in local time: the day a moment falls on, as a key. */
export function dayKey(time: number | Date): string {
	const date = new Date(time);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The 42 days a month view shows: whole weeks, Monday first, starting with the week the 1st is in. */
export function monthGrid(year: number, month: number): Date[] {
	const first = new Date(year, month, 1);
	const daysBefore = (first.getDay() + 6) % 7;
	// new Date(y, m, d) rolls over months and keeps local midnight across daylight-saving changes
	return Array.from({ length: WEEKS_SHOWN * 7 }, (_, i) => new Date(year, month, 1 - daysBefore + i));
}
