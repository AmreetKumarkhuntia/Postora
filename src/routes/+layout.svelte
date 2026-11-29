<script lang="ts">
	import '../app.css';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import NewPostDialog from '#lib/components/NewPostDialog.svelte';
	import { clock, when } from '#lib/format.ts';
	import { newPost } from '#lib/ui.svelte.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const staging = $derived(data.mode === 'staging');

	/** The platform whose login is open in the browser right now. */
	let reconnecting = $state('');
	let reconnectProblem = $state('');

	// The connect action lives on the Settings page and waits for the login in the browser, up to 5 minutes.
	const reconnect: SubmitFunction = ({ formData }) => {
		reconnecting = String(formData.get('platform'));
		reconnectProblem = '';
		return async ({ result, update }) => {
			reconnecting = '';
			if (result.type === 'failure') reconnectProblem = String(result.data?.error ?? 'The login did not work.');
			await update({ navigate: false, reset: false });
		};
	};

	const waiting = $derived(data.upcoming.length);

	// 24x24 outlines
	const NAV = [
		{ href: '/', label: 'Queue', icon: 'M4 6h16M4 12h16M4 18h10' },
		{ href: '/calendar', label: 'Calendar', icon: 'M7 3v3M17 3v3M4 10h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z' },
		{ href: '/settings', label: 'Settings', icon: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5' },
		{ href: '/help', label: 'Help', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.7.4-1.2 1-1.2 1.8M12 16.8v.2' },
	];

	// Keeps every page live while the window is open; the scheduler works whether or not it is.
	$effect(() => {
		const timer = setInterval(() => {
			if (!newPost.busy) void invalidateAll();
		}, 10_000);
		return () => clearInterval(timer);
	});
</script>

<svelte:head>
	<title>Postora</title>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="shell">
	<aside>
		<a class="brand" href="/">
			<img src={favicon} alt="" width="28" height="28" />
			Postora
		</a>

		<nav aria-label="Main">
			{#each NAV as item (item.href)}
				<a href={item.href} aria-current={page.url.pathname === item.href ? 'page' : undefined}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.icon} /></svg>
					{item.label}
					{#if item.href === '/' && waiting}<span class="badge">{waiting}</span>{/if}
				</a>
			{/each}
		</nav>

		<div class="foot">
			{#if data.dryRun}<span class="tag">dry run: nothing is really posted</span>{/if}
			<p class="status small">
				<span class="dot" class:busy={data.scheduler.busy} class:held={staging}></span>
				{#if data.scheduler.busy}
					Publishing now
				{:else if staging}
					On hold
				{:else if data.scheduler.lastTickAt}
					Running, checked {clock(data.scheduler.lastTickAt)}
				{:else}
					Starting
				{/if}
			</p>
			<!-- The action lives on the queue page; stay on whichever page the switch was used from. -->
			<form method="POST" action="/?/mode" use:enhance={() => ({ update }) => update({ navigate: false, reset: false })}>
				<input type="hidden" name="mode" value={staging ? 'publishing' : 'staging'} />
				<button class="mode" role="switch" aria-checked={!staging} aria-label="Publish the queue">
					<span class="track"><span class="thumb"></span></span>
					{staging ? 'Staging' : 'Publishing'}
				</button>
			</form>
		</div>
	</aside>

	<main>
		{#if staging}
			<p class="notice" role="status"><strong>Staging:</strong> the queue is on hold. Nothing is posted, even when due, until you switch to Publishing.</p>
		{/if}
		{#each data.brokenLogins as login (login.accountId)}
			<div class="alert login" role="alert">
				<p>
					The login for <strong>{login.label}</strong> has stopped working, so its posts cannot go out. Connect it again, choosing the same account,
					and they are sent by themselves.
				</p>
				<form method="POST" action="/settings?/connect" use:enhance={reconnect}>
					<button name="platform" value={login.platform} disabled={!!reconnecting}>
						{reconnecting === login.platform ? 'Waiting for the login in your browser' : 'Reconnect'}
					</button>
				</form>
			</div>
		{/each}
		{#if reconnectProblem}<p class="alert" role="alert">{reconnectProblem}</p>{/if}
		{#each data.expiring as login (login.label)}
			<p class="notice">
				{#if login.expired}
					The login for <strong>{login.label}</strong> expired on {when(login.expiresAt)}. Its posts will fail until you
				{:else}
					The login for <strong>{login.label}</strong> ends on {when(login.expiresAt)}. Before then,
				{/if}
				<a href="/settings">connect it again in Settings</a>.
			</p>
		{/each}
		{@render children()}
	</main>
</div>

<NewPostDialog />

<style>
	.shell {
		display: grid;
		grid-template-columns: 15rem minmax(0, 1fr);
		min-height: 100dvh;
	}

	aside {
		position: sticky;
		top: 0;
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		height: 100dvh;
		padding: 1.25rem 0.9rem;
		border-right: 1px solid var(--line);
		background: var(--surface);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0 0.5rem;
		color: var(--text);
		font-size: 1.15rem;
		font-weight: 700;
		letter-spacing: -0.01em;
		text-decoration: none;
	}

	.brand img {
		border-radius: 7px;
	}

	nav {
		display: grid;
		gap: 0.15rem;
	}

	nav a {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		padding: 0.5rem 0.6rem;
		border-radius: var(--radius-s);
		color: var(--muted);
		font-weight: 550;
		text-decoration: none;
	}

	nav a:hover {
		background: var(--raised);
		color: var(--text);
	}

	nav a[aria-current] {
		background: var(--accent-soft);
		color: var(--accent);
	}

	nav svg {
		width: 1.2rem;
		height: 1.2rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.badge {
		margin-left: auto;
		padding: 0 0.45rem;
		border-radius: 99px;
		background: var(--raised);
		color: var(--muted);
		font-size: 0.75rem;
		font-weight: 650;
	}

	nav a[aria-current] .badge {
		background: var(--surface);
		color: var(--accent);
	}

	.foot {
		display: grid;
		gap: 0.6rem;
		justify-items: start;
		margin-top: auto;
		padding: 0 0.5rem;
	}

	.foot .tag {
		white-space: normal;
	}

	.status {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--muted);
	}

	.dot {
		flex: none;
		width: 0.55rem;
		height: 0.55rem;
		border-radius: 50%;
		background: var(--ok);
	}

	.dot.busy {
		background: var(--accent);
	}

	.dot.held {
		background: var(--muted);
	}

	.mode {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.35rem 0.8rem 0.35rem 0.4rem;
		border-radius: 99px;
		font-weight: 650;
	}

	.track {
		display: flex;
		width: 2rem;
		padding: 2px;
		border-radius: 99px;
		background: var(--muted);
	}

	.thumb {
		width: 0.85rem;
		height: 0.85rem;
		border-radius: 50%;
		background: var(--surface);
		transition: margin-left 0.15s;
	}

	.mode[aria-checked='true'] .track {
		background: var(--ok);
	}

	.mode[aria-checked='true'] .thumb {
		margin-left: auto;
	}

	.login {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem 1rem;
	}

	.login p {
		flex: 1 1 18rem;
	}

	.login button {
		color: var(--text);
	}

	main {
		display: grid;
		align-content: start;
		gap: 1.25rem;
		width: 100%;
		max-width: 62rem;
		margin: 0 auto;
		padding: 1.75rem 2rem 3rem;
	}

	/* a narrow window: the sidebar becomes a bar across the top */
	@media (max-width: 760px) {
		.shell {
			grid-template-columns: minmax(0, 1fr);
		}

		aside {
			position: static;
			flex-flow: row wrap;
			align-items: center;
			gap: 0.5rem 1rem;
			height: auto;
			padding: 0.7rem 1rem;
			border-right: 0;
			border-bottom: 1px solid var(--line);
		}

		nav {
			display: flex;
			flex-wrap: wrap;
		}

		nav a {
			padding: 0.35rem 0.6rem;
		}

		.foot {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			margin: 0 0 0 auto;
			padding: 0;
		}

		main {
			padding: 1.25rem 1rem 2.5rem;
		}
	}
</style>
