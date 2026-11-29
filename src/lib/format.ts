const DAY_MS = 86_400_000;

/** "18:00" */
export const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

/** "Mon 30 Nov, 18:00" */
export const when = (ms: number) => new Date(ms).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** "Sun 29 Nov" */
export const shortDay = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/** Heading for the day a post falls on, relative to `now`. */
export function dayLabel(ms: number, now: number): string {
	const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
	const days = Math.round((midnight(ms) - midnight(now)) / DAY_MS);
	if (days < 0) return 'Overdue';
	if (days === 0) return 'Today';
	if (days === 1) return 'Tomorrow';
	return new Date(ms).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Epoch ms as a datetime-local input value, in local time. */
export const localInput = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export const fileSize = (bytes: number) => (bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
