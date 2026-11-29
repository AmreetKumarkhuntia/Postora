<script lang="ts">
	import { cachedThumb, captureThumb } from '#lib/thumbs.ts';

	/** `src` is where the video can be read from, when it still exists. `cacheKey` names the video across pages and visits. */
	let { src, cacheKey }: { src?: string; cacheKey: string } = $props();

	let image = $state<string | null>(null);
	let box: HTMLElement;

	$effect(() => {
		image = cachedThumb(cacheKey);
		if (image || !src) return;
		const [from, key] = [src, cacheKey];
		let gone = false;
		// only videos that are actually on screen are decoded
		const observer = new IntersectionObserver(([entry]) => {
			if (!entry?.isIntersecting) return;
			observer.disconnect();
			void captureThumb(from, key).then((made) => {
				if (!gone) image = made;
			});
		});
		observer.observe(box);
		return () => {
			gone = true;
			observer.disconnect();
		};
	});
</script>

<!-- decorative: the post's title is always next to it -->
<span class="thumb" bind:this={box} aria-hidden="true">
	{#if image}
		<img src={image} alt="" />
	{:else}
		<svg viewBox="0 0 24 24"><path d="M9 7.5v9l7-4.5z" /></svg>
	{/if}
</span>

<style>
	.thumb {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--thumb-width, 44px);
		aspect-ratio: 9 / 16;
		border-radius: 7px;
		background: var(--raised);
		border: 1px solid var(--line);
		overflow: hidden;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	svg {
		width: 55%;
		fill: var(--muted);
		opacity: 0.6;
	}
</style>
