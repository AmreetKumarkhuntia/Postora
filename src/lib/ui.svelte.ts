/** The New post dialog: shown once by the layout, opened from any page. */
export const newPost = $state({
	open: false,
	/** A datetime-local value to start from, when a day was picked in the calendar. */
	at: '',
	/** Uploading or saving: the layout holds its refresh while this is on. */
	busy: false,
});

export function openNewPost(at = '') {
	newPost.at = at;
	newPost.open = true;
}
