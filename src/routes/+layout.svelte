<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import { clock, when } from '#lib/format.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
	<title>Postora</title>
	<link rel="icon" href={favicon} />
</svelte:head>

<header>
	<h1>Postora</h1>
	<nav aria-label="Main">
		<a href="/" aria-current={page.url.pathname === '/' ? 'page' : undefined}>Queue</a>
		<a href="/settings" aria-current={page.url.pathname === '/settings' ? 'page' : undefined}>Settings</a>
	</nav>
	<p class="status small">
		<span class="dot" class:busy={data.scheduler.busy}></span>
		{#if data.scheduler.busy}
			Publishing now
		{:else if data.scheduler.lastTickAt}
			Running, last check {clock(data.scheduler.lastTickAt)}
		{:else}
			Starting
		{/if}
		{#if data.dryRun}<span class="tag">dry run: nothing is really posted</span>{/if}
	</p>
</header>

<main>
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

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.5rem;
		padding: 0.8rem 1.5rem;
		border-bottom: 1px solid var(--line);
		background: var(--surface);
	}

	h1 {
		font-size: 1.15rem;
	}

	nav {
		display: flex;
		gap: 0.3rem;
	}

	nav a {
		padding: 0.3rem 0.7rem;
		border-radius: 7px;
		color: var(--muted);
		text-decoration: none;
	}

	nav a[aria-current] {
		background: var(--bg);
		color: var(--text);
		font-weight: 600;
	}

	.status {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-left: auto;
		color: var(--muted);
	}

	.dot {
		width: 0.55rem;
		height: 0.55rem;
		border-radius: 50%;
		background: var(--ok);
	}

	.dot.busy {
		background: var(--accent);
	}

	main {
		display: grid;
		gap: 1rem;
		max-width: 1200px;
		margin: 0 auto;
		padding: 1.5rem;
	}
</style>
