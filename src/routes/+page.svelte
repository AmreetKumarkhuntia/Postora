<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { clock, dayLabel, fileSize, localInput, when } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Row = PageProps['data']['upcoming'][number];
	/** A video picked for scheduling. `file` is set until it has been uploaded. */
	type Pick = { label: string; source: 'upload' | 'folder'; name: string; title: string; size: number; file?: File };

	const VIDEO = /\.(mp4|mov|m4v)$/i;
	const UNIT_MS = { minutes: 60_000, hours: 3_600_000, days: 86_400_000 };

	let picks = $state<Pick[]>([]);
	let accountIds = $state<string[]>([]);
	let caption = $state('');
	let firstAt = $state(localInput(Math.ceil(Date.now() / 3_600_000) * 3_600_000));
	let every = $state(1);
	let unit = $state<keyof typeof UNIT_MS>('days');
	let busy = $state('');
	let scheduleProblem = $state('');
	let queueProblem = $state('');
	let dragging = $state(false);

	const firstMs = $derived(new Date(firstAt).getTime());
	const total = $derived(picks.length * accountIds.length);
	const labels = $derived(new Map(data.accounts.map((account) => [account.id, account.label])));
	const freshInFolder = $derived(data.watched.filter((file) => !file.scheduled).length);
	/** Upcoming posts under a heading per day. */
	const days = $derived(Map.groupBy(data.upcoming, (post) => dayLabel(post.scheduledAt, data.now)));

	// Keep the queue live while the page is open; the scheduler works whether or not it is.
	$effect(() => {
		const timer = setInterval(() => {
			if (!busy) void invalidateAll();
		}, 10_000);
		return () => clearInterval(timer);
	});

	const stem = (name: string) => name.replace(VIDEO, '').slice(0, 100);

	function addFiles(files: FileList | null | undefined) {
		scheduleProblem = '';
		for (const file of files ?? []) {
			if (!VIDEO.test(file.name)) scheduleProblem = `${file.name} was skipped: only .mp4, .mov and .m4v videos can be scheduled.`;
			else if (!picks.some((pick) => pick.file && pick.label === file.name && pick.size === file.size))
				picks.push({ label: file.name, source: 'upload', name: file.name, title: stem(file.name), size: file.size, file });
		}
	}

	const fromFolder = (name: string) => picks.findIndex((pick) => pick.source === 'folder' && pick.name === name);

	function toggleFolderFile(file: { name: string; size: number }, picked: boolean) {
		const at = fromFolder(file.name);
		if (picked && at < 0) picks.push({ label: file.name, source: 'folder', name: file.name, title: stem(file.name), size: file.size });
		if (!picked && at >= 0) picks.splice(at, 1);
	}

	/** Uploads the picked files first, then sends only their names with the form. */
	const schedule: SubmitFunction = async ({ formData, cancel }) => {
		scheduleProblem = '';
		try {
			for (const [i, pick] of picks.entries()) {
				if (!pick.file) continue;
				busy = `Uploading ${i + 1} of ${picks.length}`;
				const response = await fetch(`/api/media?name=${encodeURIComponent(pick.name)}`, { method: 'PUT', body: pick.file });
				if (!response.ok) throw new Error(`Could not upload ${pick.label}: ${(await response.text()) || response.statusText}`);
				// Remember the stored copy, so a second try does not upload again.
				pick.name = (await response.json()).name;
				pick.file = undefined;
			}
		} catch (error) {
			scheduleProblem = error instanceof Error ? error.message : String(error);
			busy = '';
			return cancel();
		}
		formData.set('items', JSON.stringify(picks.map(({ source, name, title }) => ({ source, name, title }))));
		busy = 'Scheduling';
		return async ({ result, update }) => {
			busy = '';
			if (result.type === 'failure') scheduleProblem = String(result.data?.error ?? 'Could not schedule.');
			if (result.type === 'success') {
				picks = [];
				caption = '';
			}
			await update({ reset: false });
		};
	};

	const queueAction: SubmitFunction = () => {
		queueProblem = '';
		return async ({ result, update }) => {
			if (result.type === 'failure') queueProblem = String(result.data?.error ?? 'That did not work.');
			await update({ reset: false });
		};
	};

	function progress(post: Row): string {
		if (post.status === 'publishing') return 'Publishing now';
		if (post.status === 'failed') return 'Failed';
		if (post.attempts > 0) return `Try ${post.attempts + 1} at ${clock(post.nextAttemptAt)}`;
		return post.scheduledAt <= data.now ? 'Due, next in line' : '';
	}
</script>

{#snippet row(post: Row, time: string)}
	<li class="post {post.status}">
		<div class="line">
			<time datetime={new Date(post.scheduledAt).toISOString()}>{time}</time>
			<span class="tag {post.platform}">{post.platform}</span>
			<span class="what">
				<strong>{post.title || post.file}</strong>
				<span class="muted small">{labels.get(post.accountId) ?? post.accountId} · {post.file}</span>
			</span>
			{#if progress(post)}<span class="state small">{progress(post)}</span>{/if}
			{#if post.status === 'failed'}
				<form method="POST" action="?/runNow" use:enhance={queueAction}>
					<input type="hidden" name="id" value={post.id} />
					<button>Retry</button>
				</form>
			{/if}
		</div>
		{#if post.error}<p class="error small">{post.error}</p>{/if}
		{#if post.status !== 'publishing'}
			<details>
				<summary class="small">Edit</summary>
				<form class="stack" method="POST" action="?/update" use:enhance={queueAction}>
					<input type="hidden" name="id" value={post.id} />
					<label class="field">
						<span>Title</span>
						<input name="title" value={post.title} maxlength="100" required={post.platform === 'youtube'} />
					</label>
					<label class="field">
						<span>Caption</span>
						<textarea name="caption" rows="3" value={post.caption}></textarea>
					</label>
					<label class="field">
						<span>Post at</span>
						<input type="datetime-local" name="scheduledAt" value={localInput(post.scheduledAt)} required />
					</label>
					<div class="buttons">
						<button class="primary">Save</button>
						<button formaction="?/runNow" formnovalidate>Post now</button>
						<button formaction="?/remove" formnovalidate class="danger">Delete</button>
					</div>
				</form>
			</details>
		{/if}
	</li>
{/snippet}

<div class="columns">
	<section class="card" aria-labelledby="schedule-heading">
		<form class="stack" method="POST" action="?/schedule" use:enhance={schedule}>
			<h2 id="schedule-heading">Schedule videos</h2>

			<label
				class="drop"
				class:dragging
				ondragover={(event) => {
					event.preventDefault();
					dragging = true;
				}}
				ondragleave={() => (dragging = false)}
				ondrop={(event) => {
					event.preventDefault();
					dragging = false;
					addFiles(event.dataTransfer?.files);
				}}
			>
				<input
					class="visually-hidden"
					type="file"
					multiple
					accept=".mp4,.mov,.m4v,video/mp4,video/quicktime"
					onchange={(event) => {
						addFiles(event.currentTarget.files);
						event.currentTarget.value = '';
					}}
				/>
				<strong>Drop videos here</strong>
				<span class="muted small">or click to choose. MP4, MOV or M4V.</span>
			</label>

			{#if data.watchDir}
				<details class="folder" open={freshInFolder > 0}>
					<summary class="small">
						Watched folder: {freshInFolder} new of {data.watched.length} <code class="muted">{data.watchDir}</code>
					</summary>
					{#each data.watched as file (file.name)}
						<label class="check small">
							<input type="checkbox" checked={fromFolder(file.name) >= 0} onchange={(event) => toggleFolderFile(file, event.currentTarget.checked)} />
							<span class="name">{file.name}</span>
							<span class="muted">{fileSize(file.size)}</span>
							{#if file.scheduled}<span class="tag">scheduled</span>{/if}
						</label>
					{:else}
						<p class="muted small">No videos in this folder yet.</p>
					{/each}
				</details>
			{:else}
				<p class="muted small">To schedule exports without uploading them, <a href="/settings">set a watched folder</a>.</p>
			{/if}

			{#if picks.length}
				<ol class="picks">
					{#each picks as pick, i (pick.source + pick.label)}
						<li>
							<span class="small">
								<strong>{Number.isFinite(firstMs) ? when(firstMs + i * every * UNIT_MS[unit]) : 'Pick a time'}</strong>
								<span class="muted">· {pick.label} · {fileSize(pick.size)}</span>
							</span>
							<span class="pick">
								<input bind:value={pick.title} maxlength="100" placeholder="Title (needed for YouTube)" aria-label="Title for {pick.label}" />
								<button type="button" onclick={() => picks.splice(i, 1)} aria-label="Remove {pick.label}">Remove</button>
							</span>
						</li>
					{/each}
				</ol>
			{/if}

			<fieldset>
				<legend>Post to</legend>
				{#each data.accounts as account (account.id)}
					<label class="check">
						<input type="checkbox" name="accountIds" value={account.id} bind:group={accountIds} />
						<span class="tag {account.platform}">{account.platform}</span>
						{account.label}
					</label>
				{:else}
					<p class="muted small">No accounts connected yet. <a href="/settings">Connect one in Settings.</a></p>
				{/each}
			</fieldset>

			<label class="field">
				<span>Caption</span>
				<textarea name="caption" rows="3" bind:value={caption} placeholder="Reel caption and YouTube description, hashtags included"></textarea>
			</label>

			<div class="timing">
				<label class="field">
					<span>First post at</span>
					<input type="datetime-local" name="firstAt" bind:value={firstAt} required />
				</label>
				<label class="field">
					<span>Then every</span>
					<input type="number" name="every" min="0" step="any" bind:value={every} required />
				</label>
				<label class="field">
					<span class="visually-hidden">Unit</span>
					<select name="unit" bind:value={unit}>
						<option value="minutes">minutes</option>
						<option value="hours">hours</option>
						<option value="days">days</option>
					</select>
				</label>
			</div>

			{#if scheduleProblem}<p class="alert" role="alert">{scheduleProblem}</p>{/if}

			<button class="primary" disabled={!total || !!busy}>
				{busy || (total ? `Schedule ${total} ${total === 1 ? 'post' : 'posts'}` : 'Pick videos and accounts')}
			</button>
		</form>
	</section>

	<section class="stack queue" aria-label="Queue">
		{#if queueProblem}<p class="alert" role="alert">{queueProblem}</p>{/if}

		{#if data.failed.length}
			<h2>Needs attention <span class="count">{data.failed.length}</span></h2>
			<ul class="posts">
				{#each data.failed as post (post.id)}{@render row(post, when(post.scheduledAt))}{/each}
			</ul>
		{/if}

		<h2>Upcoming <span class="count">{data.upcoming.length}</span></h2>
		{#each days as [day, posts] (day)}
			<h3>{day}</h3>
			<ul class="posts">
				{#each posts as post (post.id)}{@render row(post, day === 'Overdue' ? when(post.scheduledAt) : clock(post.scheduledAt))}{/each}
			</ul>
		{:else}
			<p class="card muted">Nothing is waiting. Add videos to fill the queue.</p>
		{/each}

		{#if data.posted.length}
			<h2>Posted <span class="count">{data.posted.length}</span></h2>
			<ul class="posts">
				{#each data.posted as post (post.id)}
					<li class="post posted">
						<div class="line">
							<time datetime={new Date(post.postedAt ?? 0).toISOString()}>{when(post.postedAt ?? 0)}</time>
							<span class="tag {post.platform}">{post.platform}</span>
							<span class="what">
								<strong>{post.title || post.file}</strong>
								<span class="muted small">{labels.get(post.accountId) ?? post.accountId}</span>
							</span>
							{#if post.resultUrl}<a class="small" href={post.resultUrl} target="_blank" rel="noreferrer">View post</a>{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<style>
	.columns {
		display: grid;
		grid-template-columns: minmax(320px, 420px) minmax(0, 1fr);
		gap: 1.5rem;
		align-items: start;
	}

	@media (max-width: 860px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.drop {
		display: grid;
		gap: 0.15rem;
		justify-items: center;
		padding: 1.4rem 1rem;
		border: 2px dashed var(--line);
		border-radius: var(--radius);
		text-align: center;
		cursor: pointer;
	}

	.drop.dragging,
	.drop:hover,
	.drop:focus-within {
		border-color: var(--accent);
	}

	.folder {
		padding: 0.5rem 0.7rem;
		border: 1px solid var(--line);
		border-radius: 7px;
	}

	.folder summary {
		cursor: pointer;
	}

	.folder .name {
		overflow-wrap: anywhere;
	}

	.picks {
		display: grid;
		gap: 0.7rem;
	}

	.picks li {
		display: grid;
		gap: 0.3rem;
		overflow-wrap: anywhere;
	}

	.pick {
		display: flex;
		gap: 0.4rem;
	}

	.timing {
		display: grid;
		grid-template-columns: minmax(0, 1.6fr) minmax(0, 0.8fr) minmax(0, 1fr);
		gap: 0.5rem;
		align-items: end;
	}

	.count {
		margin-left: 0.2rem;
		color: var(--muted);
		font-weight: 400;
	}

	.posts {
		display: grid;
		gap: 0.5rem;
	}

	.post {
		display: grid;
		gap: 0.4rem;
		padding: 0.7rem 0.9rem;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
	}

	.post.failed {
		border-color: var(--danger);
	}

	.post.publishing {
		border-color: var(--accent);
	}

	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem 0.7rem;
	}

	.line time {
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}

	.what {
		display: grid;
		flex: 1 1 12rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.state {
		color: var(--muted);
	}

	.publishing .state {
		color: var(--accent);
		font-weight: 600;
	}

	.failed .state,
	.error {
		color: var(--danger);
	}

	.error {
		overflow-wrap: anywhere;
	}

	.post summary {
		width: fit-content;
		color: var(--muted);
		cursor: pointer;
	}

	.post details[open] summary {
		margin-bottom: 0.6rem;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
</style>
