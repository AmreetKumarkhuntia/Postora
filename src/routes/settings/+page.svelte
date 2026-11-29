<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { when } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** The platform whose login is open in the browser right now. */
	let connecting = $state('');

	const connect: SubmitFunction = ({ formData }) => {
		connecting = String(formData.get('platform'));
		return async ({ update }) => {
			connecting = '';
			await update();
		};
	};

	const name = (platform: string) => (platform === 'youtube' ? 'YouTube' : platform[0]!.toUpperCase() + platform.slice(1));
</script>

<header class="page-head">
	<h1>Settings</h1>
</header>

<div class="stack page">
	{#if form?.error}<p class="alert" role="alert">{form.error}</p>{/if}
	{#if form?.connected}<p class="notice" role="status">Connected: {form.connected.join(', ')}</p>{/if}

	<section class="card stack" aria-labelledby="accounts-heading">
		<h2 id="accounts-heading">Accounts</h2>
		<p class="muted small">
			Logins are kept by sociocon in this PC's credential store and shared with its MCP server. App keys are added once: right-click
			Postora's tray icon and choose <strong>Set up app keys</strong>, or run <code>npx sociocon setup</code>.
		</p>

		<ul class="accounts">
			{#each data.accounts as account (account.id)}
				<li>
					<span class="tag {account.platform}">{account.platform}</span>
					<span class="who">
						<strong>
							{account.label}
							{#if data.brokenLogins.some((login) => login.accountId === account.id)}<span class="tag broken">login not working</span>{/if}
						</strong>
						<span class="muted small">{account.id}</span>
						{#if account.expiresAt}<span class="muted small">Login ends {when(Date.parse(account.expiresAt))}</span>{/if}
					</span>
					<!-- Two steps: disconnecting revokes the login for sociocon too. -->
					<details class="confirm">
						<summary class="small">Disconnect</summary>
						<form method="POST" action="?/disconnect" use:enhance>
							<input type="hidden" name="id" value={account.id} />
							<button class="danger">Yes, disconnect {account.label}</button>
						</form>
					</details>
				</li>
			{:else}
				<li class="muted">No accounts connected yet.</li>
			{/each}
		</ul>

		<form class="buttons" method="POST" action="?/connect" use:enhance={connect}>
			{#each data.platforms as platform (platform)}
				<button name="platform" value={platform} disabled={!!connecting}>Connect {name(platform)}</button>
			{/each}
		</form>
		{#if connecting}
			<p class="notice" role="status">Finish the {name(connecting)} login in the browser tab that just opened. This page continues when you are done.</p>
		{/if}
	</section>

	<section class="card stack" aria-labelledby="folder-heading">
		<h2 id="folder-heading">Watched folder</h2>
		<p class="muted small">Videos in this folder show up when you make a new post, ready to schedule without uploading. Postora never changes or deletes them.</p>
		<form class="inline" method="POST" action="?/watchDir" use:enhance={() => ({ update }) => update({ reset: false })}>
			<label class="field">
				<span>Folder on this PC</span>
				<input name="watchDir" value={data.watchDir} placeholder="E:\Shorts\ready" spellcheck="false" />
			</label>
			<button class="primary">Save</button>
		</form>
		{#if data.watchDir}<p class="small muted">{data.watched.length} {data.watched.length === 1 ? 'video' : 'videos'} found.</p>{/if}
	</section>

	<section class="card stack" aria-labelledby="tray-heading">
		<h2 id="tray-heading">Running in the background</h2>
		<p class="muted small">
			Closing this window does not stop Postora. It keeps posting from the system tray, next to the clock. Windows hides new tray icons under the
			<strong>^</strong> arrow: drag the Postora icon out of there to keep it in view. Click the icon to open this window again; right-click it for
			<strong>Start when I sign in</strong> and <strong>Quit</strong>.
		</p>
	</section>

	<p class="muted small">To let an AI agent schedule and publish for you, see <a href="/help">Help: connect an agent</a>.</p>
</div>

<style>
	.page {
		max-width: 46rem;
	}

	.accounts {
		display: grid;
		gap: 0.6rem;
	}

	.accounts li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
	}

	.who {
		display: grid;
		flex: 1 1 12rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.broken {
		border-color: transparent;
		background: var(--danger-soft);
		color: var(--danger);
	}

	.confirm summary {
		color: var(--danger);
		cursor: pointer;
	}

	.confirm form {
		margin-top: 0.4rem;
	}

	.inline {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: end;
	}

	.inline .field {
		flex: 1 1 16rem;
	}
</style>
