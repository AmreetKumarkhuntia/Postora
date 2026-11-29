<script lang="ts">
	import { dayKey, monthGrid } from '#lib/calendar.ts';
	import PostRow from '#lib/components/PostRow.svelte';
	import { clock, localInput } from '#lib/format.ts';
	import type { PostView } from '#lib/types.ts';
	import { openNewPost } from '#lib/ui.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const SHOWN_PER_DAY = 3;
	const DEFAULT_HOUR = 18;

	/** A posted video sits on the day it went out, everything else on the day it is due. */
	const moment = (post: PostView) => (post.status === 'posted' ? (post.postedAt ?? post.scheduledAt) : post.scheduledAt);

	const today = $derived(dayKey(data.now));
	// The month on screen is the person's choice from here on; a data refresh must not move it.
	const firstOfThisMonth = () => new Date(new Date().getFullYear(), new Date().getMonth(), 1);
	let month = $state(firstOfThisMonth());
	let selected = $state(dayKey(new Date()));

	const days = $derived(monthGrid(month.getFullYear(), month.getMonth()));
	const byDay = $derived(
		Map.groupBy(
			[...data.upcoming, ...data.failed, ...data.posted].sort((a, b) => moment(a) - moment(b)),
			(post) => dayKey(moment(post)),
		),
	);
	const selectedPosts = $derived(byDay.get(selected) ?? []);
	const selectedDate = $derived(new Date(`${selected}T00:00`));

	const title = (date: Date) => date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
	const long = (date: Date) => date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

	function move(months: number) {
		month = new Date(month.getFullYear(), month.getMonth() + months, 1);
	}

	function goToday() {
		month = firstOfThisMonth();
		selected = today;
	}

	/** The picked day at 6 pm, or an hour from now when that has already passed. */
	function scheduleOnSelected() {
		const evening = new Date(selectedDate).setHours(DEFAULT_HOUR, 0, 0, 0);
		openNewPost(localInput(evening > Date.now() ? evening : Math.ceil(Date.now() / 3_600_000) * 3_600_000));
	}

	function describe(date: Date, posts: PostView[]): string {
		const count = posts.length ? `${posts.length} ${posts.length === 1 ? 'post' : 'posts'}` : 'no posts';
		return `${long(date)}, ${count}`;
	}
</script>

<header class="page-head">
	<h1>Calendar</h1>
	<button class="primary" onclick={() => openNewPost()}>New post</button>
</header>

<section class="card month" aria-label={title(month)}>
	<div class="bar">
		<h2 aria-live="polite">{title(month)}</h2>
		<div class="buttons">
			<button onclick={goToday}>Today</button>
			<button onclick={() => move(-1)} aria-label="Previous month">‹</button>
			<button onclick={() => move(1)} aria-label="Next month">›</button>
		</div>
	</div>

	<div class="grid">
		{#each days.slice(0, 7) as date (date.getDay())}<span class="weekday label">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>{/each}
		{#each days as date (date.getTime())}
			{@const key = dayKey(date)}
			{@const posts = byDay.get(key) ?? []}
			<button
				class="cell"
				class:other={date.getMonth() !== month.getMonth()}
				class:today={key === today}
				aria-pressed={key === selected}
				aria-label={describe(date, posts)}
				onclick={() => (selected = key)}
			>
				<span class="number">{date.getDate()}</span>
				{#each posts.slice(0, SHOWN_PER_DAY) as post (post.id)}
					<span class="chip {post.platform} {post.status}">
						<span class="at">{clock(moment(post))}</span>
						<span class="name">{post.title || post.file}</span>
					</span>
				{/each}
				{#if posts.length > SHOWN_PER_DAY}<span class="more small">+{posts.length - SHOWN_PER_DAY} more</span>{/if}
			</button>
		{/each}
	</div>

	<p class="legend small muted">
		<span class="key youtube"></span> YouTube
		<span class="key instagram"></span> Instagram
		<span class="key posted"></span> posted
		<span class="key failed"></span> failed
	</p>
</section>

<section class="stack" aria-labelledby="day-heading">
	<div class="page-head">
		<h2 id="day-heading">{long(selectedDate)} <span class="count">{selectedPosts.length}</span></h2>
		<button onclick={scheduleOnSelected}>Schedule on this day</button>
	</div>
	{#if selectedPosts.length}
		<ul class="rows">
			{#each selectedPosts as post (post.id)}<PostRow {post} time={clock(moment(post))} />{/each}
		</ul>
	{:else}
		<p class="empty">Nothing on this day.</p>
	{/if}
</section>

<style>
	.month {
		display: grid;
		gap: 0.9rem;
		padding: 1rem;
		container-type: inline-size;
	}

	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 4px;
	}

	.weekday {
		padding: 0 0.4rem;
	}

	.cell {
		display: grid;
		align-content: start;
		gap: 3px;
		min-height: 6.4rem;
		padding: 0.35rem;
		border-color: transparent;
		background: var(--raised);
		font-weight: 400;
		text-align: left;
		white-space: normal;
	}

	.cell.other {
		background: none;
		color: var(--muted);
	}

	.cell.other .chip {
		opacity: 0.55;
	}

	.cell[aria-pressed='true'] {
		border-color: var(--accent);
		background: var(--accent-soft);
	}

	.number {
		justify-self: start;
		min-width: 1.6rem;
		padding: 0 0.3rem;
		border-radius: 99px;
		font-size: 0.85rem;
		font-weight: 650;
		text-align: center;
	}

	.today .number {
		background: var(--accent);
		color: var(--on-accent);
	}

	.chip {
		display: flex;
		gap: 0.3rem;
		min-width: 0;
		padding: 0 0.3rem;
		border-left: 3px solid var(--muted);
		border-radius: 3px;
		background: var(--surface);
		font-size: 0.72rem;
		line-height: 1.5;
	}

	.chip.youtube {
		border-left-color: var(--youtube);
	}

	.chip.instagram {
		border-left-color: var(--instagram);
	}

	.chip.posted {
		opacity: 0.6;
	}

	.chip.failed {
		background: var(--danger-soft);
		color: var(--danger);
	}

	.at {
		flex: none;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
	}

	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.more {
		color: var(--muted);
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}

	.key {
		width: 0.7rem;
		height: 0.7rem;
		margin-left: 0.6rem;
		border-radius: 3px;
		background: var(--muted);
	}

	.key:first-child {
		margin-left: 0;
	}

	.key.youtube {
		background: var(--youtube);
	}

	.key.instagram {
		background: var(--instagram);
	}

	.key.posted {
		opacity: 0.5;
	}

	.key.failed {
		background: var(--danger);
	}

	/* narrow days keep their numbers and times; a title cut to two letters would only be noise */
	@container (max-width: 46rem) {
		.cell {
			min-height: 4.2rem;
		}

		.chip .name {
			display: none;
		}
	}
</style>
