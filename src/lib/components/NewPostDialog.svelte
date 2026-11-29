<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { page } from '$app/state';
	import { fileSize, localInput, when } from '#lib/format.ts';
	import type { WatchedVideo } from '#lib/types.ts';
	import { newPost } from '#lib/ui.svelte.ts';
	import Thumb from './Thumb.svelte';

	/** A video picked for scheduling. `file` is set until it has been uploaded. */
	type PickedVideo = { label: string; source: 'upload' | 'folder'; name: string; title: string; size: number; file?: File; preview: string; key: string };

	const VIDEO = /\.(mp4|mov|m4v)$/i;
	const UNIT_MS = { minutes: 60_000, hours: 3_600_000, days: 86_400_000 };
	const HOUR_MS = 3_600_000;

	const accounts: { id: string; platform: string; label: string }[] = $derived(page.data.accounts);
	const watched: WatchedVideo[] = $derived(page.data.watched);
	const watchDir: string = $derived(page.data.watchDir);

	let dialog: HTMLDialogElement;
	let picks = $state<PickedVideo[]>([]);
	let accountIds = $state<string[]>([]);
	let caption = $state('');
	let firstAt = $state('');
	let every = $state(1);
	let unit = $state<keyof typeof UNIT_MS>('days');
	let progress = $state('');
	let problem = $state('');
	let dragging = $state(false);

	const firstMs = $derived(new Date(firstAt).getTime());
	const total = $derived(picks.length * accountIds.length);
	const fresh = $derived(watched.filter((file) => !file.scheduled).length);

	$effect(() => {
		if (newPost.open && !dialog.open) {
			// a day picked in the calendar, or else the next full hour
			firstAt = newPost.at || localInput(Math.ceil(Date.now() / HOUR_MS) * HOUR_MS);
			problem = '';
			dialog.showModal();
		}
		if (!newPost.open && dialog.open) dialog.close();
	});

	const stem = (name: string) => name.replace(VIDEO, '').slice(0, 100);

	function addFiles(files: FileList | null | undefined) {
		problem = '';
		for (const file of files ?? []) {
			if (!VIDEO.test(file.name)) problem = `${file.name} was skipped: only .mp4, .mov and .m4v videos can be scheduled.`;
			else if (!picks.some((pick) => pick.source === 'upload' && pick.label === file.name && pick.size === file.size))
				picks.push({
					label: file.name,
					source: 'upload',
					name: file.name,
					title: stem(file.name),
					size: file.size,
					file,
					preview: URL.createObjectURL(file),
					key: `picked:${file.name}:${file.size}:${file.lastModified}`,
				});
		}
	}

	const fromFolder = (name: string) => picks.findIndex((pick) => pick.source === 'folder' && pick.name === name);

	function toggleFolderFile(file: WatchedVideo, picked: boolean) {
		const at = fromFolder(file.name);
		if (picked && at < 0)
			picks.push({
				label: file.name,
				source: 'folder',
				name: file.name,
				title: stem(file.name),
				size: file.size,
				preview: `/api/media?folder=${encodeURIComponent(file.name)}`,
				// the same key the queue uses for this file, so its thumbnail is made once
				key: file.path,
			});
		if (!picked && at >= 0) remove(at);
	}

	function remove(index: number) {
		const [pick] = picks.splice(index, 1);
		if (pick?.source === 'upload') URL.revokeObjectURL(pick.preview);
	}

	/** Uploads the files first, so the form only carries their names. */
	const schedule: SubmitFunction = async ({ formData, cancel }) => {
		problem = '';
		newPost.busy = true;
		try {
			for (const [i, pick] of picks.entries()) {
				if (!pick.file) continue;
				progress = `Uploading ${i + 1} of ${picks.length}`;
				const response = await fetch(`/api/media?name=${encodeURIComponent(pick.name)}`, { method: 'PUT', body: pick.file });
				if (!response.ok) throw new Error(`Could not upload ${pick.label}: ${(await response.text()) || response.statusText}`);
				// Remember the stored copy, so a second try does not upload again.
				pick.name = (await response.json()).name;
				pick.file = undefined;
			}
		} catch (error) {
			problem = error instanceof Error ? error.message : String(error);
			progress = '';
			newPost.busy = false;
			return cancel();
		}
		formData.set('items', JSON.stringify(picks.map(({ source, name, title }) => ({ source, name, title }))));
		progress = 'Scheduling';
		return async ({ result, update }) => {
			progress = '';
			newPost.busy = false;
			if (result.type === 'failure') problem = String(result.data?.error ?? 'Could not schedule.');
			if (result.type === 'success') {
				for (const pick of picks) if (pick.source === 'upload') URL.revokeObjectURL(pick.preview);
				picks = [];
				caption = '';
				newPost.open = false;
			}
			// the action lives on the queue page; stay on the page the dialog was opened from
			await update({ reset: false, navigate: false });
		};
	};
</script>

<dialog
	bind:this={dialog}
	aria-labelledby="new-post-title"
	onclose={() => (newPost.open = false)}
	oncancel={(event) => {
		// Esc must not throw away an upload in progress
		if (newPost.busy) event.preventDefault();
	}}
>
	<form method="POST" action="/?/schedule" use:enhance={schedule}>
		<header>
			<h2 id="new-post-title">New post</h2>
			<button type="button" class="quiet" disabled={newPost.busy} onclick={() => dialog.close()}>Cancel</button>
		</header>

		<div class="body stack">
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

			{#if watchDir}
				<details class="folder" open={fresh > 0}>
					<summary class="small">
						<strong>Watched folder</strong>
						<span class="muted">{fresh} new of {watched.length}</span>
					</summary>
					<div class="files">
						{#each watched as file (file.name)}
							<label class="check small">
								<input type="checkbox" checked={fromFolder(file.name) >= 0} onchange={(event) => toggleFolderFile(file, event.currentTarget.checked)} />
								<Thumb src={`/api/media?folder=${encodeURIComponent(file.name)}`} cacheKey={file.path} />
								<span class="name">{file.name}</span>
								<span class="muted">{fileSize(file.size)}</span>
								{#if file.scheduled}<span class="tag">scheduled</span>{/if}
							</label>
						{:else}
							<p class="muted small">No videos in <code>{watchDir}</code> yet.</p>
						{/each}
					</div>
				</details>
			{:else}
				<p class="muted small">To schedule exports without uploading them, <a href="/settings" onclick={() => dialog.close()}>set a watched folder</a>.</p>
			{/if}

			{#if picks.length}
				<div class="field">
					<span>Videos, in the order they go out</span>
					<ol class="picks">
						{#each picks as pick, i (pick.key)}
							<li>
								<Thumb src={pick.preview} cacheKey={pick.key} />
								<div class="pick">
									<span class="small">
										<strong>{Number.isFinite(firstMs) ? when(firstMs + i * every * UNIT_MS[unit]) : 'Pick a time'}</strong>
										<span class="muted">· {pick.label} · {fileSize(pick.size)}</span>
									</span>
									<input bind:value={pick.title} maxlength="100" placeholder="Title (needed for YouTube)" aria-label="Title for {pick.label}" />
								</div>
								<button type="button" class="quiet" onclick={() => remove(i)} aria-label="Remove {pick.label}">Remove</button>
							</li>
						{/each}
					</ol>
				</div>
			{/if}

			<fieldset>
				<legend>Post to</legend>
				<div class="accounts">
					{#each accounts as account (account.id)}
						<label class="check">
							<input type="checkbox" name="accountIds" value={account.id} bind:group={accountIds} />
							<span class="tag {account.platform}">{account.platform}</span>
							<span class="name">{account.label}</span>
						</label>
					{:else}
						<p class="muted small">No accounts connected yet. <a href="/settings" onclick={() => dialog.close()}>Connect one in Settings.</a></p>
					{/each}
				</div>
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
		</div>

		<footer>
			{#if problem}<p class="alert small" role="alert">{problem}</p>{/if}
			<button class="primary" disabled={!total || newPost.busy}>
				{progress || (total ? `Schedule ${total} ${total === 1 ? 'post' : 'posts'}` : 'Pick videos and accounts')}
			</button>
		</footer>
	</form>
</dialog>

<style>
	dialog {
		width: min(34rem, calc(100vw - 2rem));
		max-height: calc(100dvh - 2rem);
		padding: 0;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 24px 60px rgb(0 0 0 / 0.35);
	}

	dialog::backdrop {
		background: rgb(8 9 14 / 0.55);
	}

	/* a column inside the dialog, so the middle scrolls and the button stays in reach */
	dialog[open] form {
		display: flex;
		flex-direction: column;
		max-height: calc(100dvh - 2rem);
	}

	header,
	footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.9rem 1.25rem;
	}

	header {
		border-bottom: 1px solid var(--line);
	}

	footer {
		flex-wrap: wrap;
		justify-content: flex-end;
		border-top: 1px solid var(--line);
	}

	footer .alert {
		flex: 1 1 100%;
	}

	footer .primary {
		flex: 1;
	}

	.body {
		padding: 1.25rem;
		overflow-y: auto;
	}

	.drop {
		display: grid;
		gap: 0.15rem;
		justify-items: center;
		padding: 1.5rem 1rem;
		border: 2px dashed var(--line);
		border-radius: var(--radius);
		text-align: center;
		cursor: pointer;
	}

	.drop.dragging,
	.drop:hover,
	.drop:focus-within {
		border-color: var(--accent);
		background: var(--accent-soft);
	}

	.folder {
		padding: 0.6rem 0.8rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-s);
	}

	.folder summary {
		cursor: pointer;
	}

	.files {
		display: grid;
		gap: 0.2rem;
		max-height: 14rem;
		margin-top: 0.5rem;
		overflow-y: auto;
		--thumb-width: 26px;
	}

	.name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.picks {
		display: grid;
		gap: 0.6rem;
	}

	.picks li {
		display: flex;
		align-items: center;
		gap: 0.7rem;
	}

	.pick {
		display: grid;
		flex: 1;
		gap: 0.3rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.accounts {
		display: grid;
		margin-top: 0.3rem;
	}

	.timing {
		display: grid;
		grid-template-columns: minmax(0, 1.7fr) minmax(0, 0.8fr) minmax(0, 1fr);
		gap: 0.5rem;
		align-items: end;
	}
</style>
