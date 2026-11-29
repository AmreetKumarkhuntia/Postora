<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { when } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** The platform whose login is open in another tab right now. */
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
						<strong>{account.label}</strong>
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
		<p class="muted small">Videos in this folder show up on the Queue page, ready to schedule without uploading. Postora never changes or deletes them.</p>
		<form class="inline" method="POST" action="?/watchDir" use:enhance={() => ({ update }) => update({ reset: false })}>
			<label class="field">
				<span>Folder on this PC</span>
				<input name="watchDir" value={data.watchDir} placeholder="E:\Shorts\ready" spellcheck="false" />
			</label>
			<button class="primary">Save</button>
		</form>
		{#if data.watchDir}<p class="small muted">{data.watchedCount} {data.watchedCount === 1 ? 'video' : 'videos'} found.</p>{/if}
	</section>

	<section class="card stack" aria-labelledby="mcp-heading">
		<h2 id="mcp-heading">Use Postora from an agent</h2>
		<p class="muted small">Postora is also an MCP server while it runs, so an agent can list the queue and schedule or publish posts. Add it to Claude Code with:</p>
		<p><code>claude mcp add --transport http postora {data.mcpUrl}</code></p>
		<p class="muted small">Other MCP clients: a Streamable HTTP server at <code>{data.mcpUrl}</code>.</p>
	</section>
</div>

<style>
	.page {
		max-width: 720px;
	}

	.accounts {
		display: grid;
		gap: 0.5rem;
	}

	.accounts li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.7rem;
	}

	.who {
		display: grid;
		flex: 1 1 12rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.confirm summary {
		color: var(--danger);
		cursor: pointer;
	}

	.confirm form {
		margin-top: 0.4rem;
	}

	.buttons,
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
