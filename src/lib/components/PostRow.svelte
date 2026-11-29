<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { page } from '$app/state';
	import { clock, localInput } from '#lib/format.ts';
	import type { PostView } from '#lib/types.ts';
	import Thumb from './Thumb.svelte';

	/** `time` is the large label (a time of day, or a date and time); `day` an optional second line under it. */
	let { post, time, day = '' }: { post: PostView; time: string; day?: string } = $props();

	let editing = $state(false);
	let problem = $state('');

	const accounts: { id: string; label: string }[] = $derived(page.data.accounts);
	const account = $derived(accounts.find((a) => a.id === post.accountId)?.label ?? post.accountId);
	const open = $derived(post.status === 'pending' || post.status === 'failed');
	const brokenLogins: { accountId: string }[] = $derived(page.data.brokenLogins);
	/** Still waiting, on an account that cannot post right now. */
	const loginNeeded = $derived(post.status === 'pending' && brokenLogins.some((login) => login.accountId === post.accountId));

	const progress = $derived.by(() => {
		if (post.status === 'publishing') return 'Publishing now';
		if (post.status === 'failed') return 'Failed';
		if (post.status === 'posted') return '';
		if (post.attempts > 0) return `Try ${post.attempts + 1} at ${clock(post.nextAttemptAt)}`;
		if (post.scheduledAt > page.data.now) return '';
		return page.data.mode === 'staging' ? 'Held' : 'Due, next in line';
	});

	// These actions live on the queue page; a row on another page must stay on its page.
	const act: SubmitFunction = () => {
		problem = '';
		return async ({ result, update }) => {
			if (result.type === 'failure') problem = String(result.data?.error ?? 'That did not work.');
			else editing = false;
			await update({ reset: false, navigate: false });
		};
	};
</script>

<li class="row {post.status}">
	<div class="pic"><Thumb src={post.hasMedia ? `/api/media?post=${post.id}` : undefined} cacheKey={post.mediaPath} /></div>

	<div class="when">
		<time datetime={new Date(post.postedAt ?? post.scheduledAt).toISOString()}>{time}</time>
		{#if day}<span class="muted small">{day}</span>{/if}
	</div>

	<div class="what">
		<strong>{post.title || post.file}</strong>
		<span class="meta small">
			<span class="tag {post.platform}">{post.platform}</span>
			<span class="muted">{account} · {post.file}</span>
		</span>
	</div>

	<div class="side">
		{#if loginNeeded}
			<span class="state small warn">Login needed</span>
		{:else if progress}
			<span class="state small">{progress}</span>
		{/if}
		{#if post.status === 'posted' && post.resultUrl}
			<a class="small" href={post.resultUrl} target="_blank" rel="noreferrer">View post</a>
		{/if}
		{#if post.status === 'failed'}
			<form method="POST" action="/?/runNow" use:enhance={act}>
				<input type="hidden" name="id" value={post.id} />
				<button>Retry</button>
			</form>
		{/if}
		{#if open}
			<button type="button" class="quiet" aria-expanded={editing} onclick={() => (editing = !editing)}>{editing ? 'Close' : 'Edit'}</button>
		{/if}
	</div>

	{#if post.error && post.status !== 'posted'}<p class="problem small">{post.error}</p>{/if}
	{#if problem}<p class="problem small" role="alert">{problem}</p>{/if}

	{#if editing && open}
		<form class="edit stack" method="POST" action="/?/update" use:enhance={act}>
			<input type="hidden" name="id" value={post.id} />
			<label class="field">
				<span>Title</span>
				<input name="title" value={post.title} maxlength="100" required={post.platform === 'youtube'} />
			</label>
			<label class="field">
				<span>Caption</span>
				<textarea name="caption" rows="3" value={post.caption}></textarea>
			</label>
			<label class="field time">
				<span>Post at</span>
				<input type="datetime-local" name="scheduledAt" value={localInput(post.scheduledAt)} required />
			</label>
			<div class="buttons">
				<button class="primary">Save</button>
				<button formaction="/?/runNow" formnovalidate>Post now</button>
				<button formaction="/?/remove" formnovalidate class="danger">Delete</button>
			</div>
		</form>
	{/if}
</li>

<style>
	.row {
		display: grid;
		grid-template-columns: auto 5.5rem minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.5rem 0.9rem;
		padding: 0.6rem 0.9rem 0.6rem 0.6rem;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow: var(--shadow);
	}

	.row.failed {
		border-color: var(--danger);
	}

	.row.publishing {
		border-color: var(--accent);
	}

	.row.posted {
		box-shadow: none;
	}

	.pic {
		display: flex;
	}

	.when {
		display: grid;
		line-height: 1.25;
	}

	time {
		font-weight: 650;
		font-variant-numeric: tabular-nums;
	}

	.what {
		display: grid;
		gap: 0.15rem;
		min-width: 0;
	}

	.what strong {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		min-width: 0;
	}

	.meta .muted {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.side {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}

	.state {
		color: var(--muted);
		white-space: nowrap;
	}

	.publishing .state {
		color: var(--accent);
		font-weight: 650;
	}

	.failed .state,
	.state.warn,
	.problem {
		color: var(--danger);
	}

	.problem,
	.edit {
		grid-column: 1 / -1;
	}

	.problem {
		overflow-wrap: anywhere;
	}

	.edit {
		margin-top: 0.3rem;
		padding-top: 0.9rem;
		border-top: 1px solid var(--line);
	}

	.time {
		max-width: 16rem;
	}

	@media (max-width: 640px) {
		.row {
			grid-template-columns: auto minmax(0, 1fr);
			align-items: start;
		}

		/* the picture stays beside the three lines of text instead of sitting above them */
		.pic {
			grid-row: 1 / span 3;
		}

		.when {
			grid-column: 2;
			display: flex;
			gap: 0.5rem;
			align-items: baseline;
		}

		.what,
		.side {
			grid-column: 2;
		}
	}
</style>
