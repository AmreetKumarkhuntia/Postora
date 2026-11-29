<script lang="ts">
	import PostRow from '#lib/components/PostRow.svelte';
	import { clock, dayLabel, shortDay } from '#lib/format.ts';
	import { openNewPost } from '#lib/ui.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const days = $derived(Map.groupBy(data.upcoming, (post) => dayLabel(post.scheduledAt, data.now)));
	const nothing = $derived(!data.upcoming.length && !data.failed.length && !data.posted.length);
</script>

<header class="page-head">
	<h1>Queue</h1>
	<button class="primary" onclick={() => openNewPost()}>New post</button>
</header>

{#if nothing}
	<div class="empty">
		<p><strong>Nothing scheduled yet.</strong></p>
		<p>Pick your videos, choose when the first one goes out, and Postora posts them on time.</p>
		<button class="primary" onclick={() => openNewPost()}>Schedule your first posts</button>
	</div>
{:else}
	{#if data.failed.length}
		<section class="stack" aria-labelledby="failed-heading">
			<h2 id="failed-heading">Needs attention <span class="count">{data.failed.length}</span></h2>
			<ul class="rows">
				{#each data.failed as post (post.id)}<PostRow {post} time={clock(post.scheduledAt)} day={shortDay(post.scheduledAt)} />{/each}
			</ul>
		</section>
	{/if}

	<section class="stack" aria-labelledby="upcoming-heading">
		<h2 id="upcoming-heading">Upcoming <span class="count">{data.upcoming.length}</span></h2>
		{#each days as [day, posts] (day)}
			<div class="day">
				<h3>{day}</h3>
				<ul class="rows">
					{#each posts as post (post.id)}
						<PostRow {post} time={clock(post.scheduledAt)} day={day === 'Overdue' ? shortDay(post.scheduledAt) : ''} />
					{/each}
				</ul>
			</div>
		{:else}
			<p class="empty">Nothing is waiting to go out.</p>
		{/each}
	</section>

	{#if data.posted.length}
		<section class="stack" aria-labelledby="posted-heading">
			<h2 id="posted-heading">Posted <span class="count">{data.posted.length}</span></h2>
			<ul class="rows">
				{#each data.posted as post (post.id)}
					<PostRow {post} time={clock(post.postedAt ?? post.scheduledAt)} day={shortDay(post.postedAt ?? post.scheduledAt)} />
				{/each}
			</ul>
		</section>
	{/if}
{/if}

<style>
	.day {
		display: grid;
		gap: 0.5rem;
	}
</style>
