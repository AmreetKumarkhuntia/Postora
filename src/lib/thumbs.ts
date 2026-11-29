// Thumbnails are made in the window, from the video itself, and kept in its local storage: no ffmpeg to ship,
// and a posted video keeps its picture after Postora has deleted the uploaded copy.
const PREFIX = 'thumb:';
const WIDTH = 108;
const HEIGHT = 192;
const SEEK_SECONDS = 0.5;
const GIVE_UP_MS = 20_000;

export function cachedThumb(key: string): string | null {
	try {
		return localStorage.getItem(PREFIX + key);
	} catch {
		return null;
	}
}

function remember(key: string, image: string): void {
	try {
		localStorage.setItem(PREFIX + key, image);
	} catch {
		// Storage is full. Every thumbnail can be made again, so drop them all rather than track which are old.
		for (const stored of Object.keys(localStorage)) if (stored.startsWith(PREFIX)) localStorage.removeItem(stored);
		try {
			localStorage.setItem(PREFIX + key, image);
		} catch {
			// shown from memory this time
		}
	}
}

/** A small JPEG of a frame near the start of the video at `src`, or null when this browser cannot play it. */
export function captureThumb(src: string, key: string): Promise<string | null> {
	return new Promise((resolve) => {
		const video = document.createElement('video');
		const finish = (image: string | null) => {
			clearTimeout(timer);
			// lets the browser free the decoder and stop downloading
			video.removeAttribute('src');
			video.load();
			resolve(image);
		};
		const timer = setTimeout(() => finish(null), GIVE_UP_MS);
		video.muted = true;
		video.preload = 'auto';
		video.onerror = () => finish(null);
		video.onloadeddata = () => {
			video.currentTime = Math.min(SEEK_SECONDS, (video.duration || 0) / 2);
		};
		video.onseeked = () => {
			const canvas = document.createElement('canvas');
			canvas.width = WIDTH;
			canvas.height = HEIGHT;
			const context = canvas.getContext('2d');
			if (!context || !video.videoWidth) return finish(null);
			// cover the frame, cropping what does not fit, so wide videos still fill a vertical thumbnail
			const scale = Math.max(WIDTH / video.videoWidth, HEIGHT / video.videoHeight);
			const [width, height] = [video.videoWidth * scale, video.videoHeight * scale];
			context.drawImage(video, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height);
			const image = canvas.toDataURL('image/jpeg', 0.72);
			remember(key, image);
			finish(image);
		};
		video.src = src;
	});
}
