<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let copied = $state('');
	let selected = $state('');

	const claudeCode = $derived(`claude mcp add --transport http postora ${data.mcpUrl}`);
	const byUrl = $derived(JSON.stringify({ mcpServers: { postora: { url: data.mcpUrl } } }, null, 2));
	const byCommand = $derived(JSON.stringify({ mcpServers: { postora: { command: 'npx', args: ['-y', 'mcp-remote', data.mcpUrl] } } }, null, 2));

	async function copy(text: string, code: Element | null | undefined) {
		try {
			await navigator.clipboard.writeText(text);
			copied = text;
		} catch {
			// The clipboard can be refused; leave the text selected so Ctrl+C still does it.
			if (code) getSelection()?.selectAllChildren(code);
			selected = text;
		}
		setTimeout(() => (copied = selected = ''), 2500);
	}

	const PROMPTS = [
		'Which accounts are connected in Postora, and what is in the queue?',
		'Schedule E:\\Shorts\\ready\\episode-12.mp4 on my gaming channel and my Instagram for tomorrow at 6 pm, title "Episode 12".',
		'Schedule every unscheduled video in my watched folder on my main channel, one a day at 6 pm, starting tomorrow.',
		'Move the post for Friday to Saturday at 9 am and change its caption to "Weekend drop".',
		'One of my posts failed. Tell me why and try it again.',
	];
</script>

{#snippet block(text: string)}
	<div class="code">
		<pre><code>{text}</code></pre>
		<button type="button" onclick={(event) => copy(text, event.currentTarget.previousElementSibling)}>
			{copied === text ? 'Copied' : selected === text ? 'Press Ctrl+C' : 'Copy'}
		</button>
	</div>
{/snippet}

<header class="page-head">
	<h1>Help</h1>
</header>

<div class="stack page">
	<section class="card stack" aria-labelledby="connect-heading">
		<h2 id="connect-heading">Connect an agent</h2>
		<p>
			While Postora is running, an AI agent on this PC can see the queue and schedule or publish posts for you. It connects over MCP at
			<code>{data.mcpUrl}</code>.
		</p>

		<h3>Claude Code</h3>
		<p class="small">Run this once in a terminal. Check it with <code>claude mcp list</code>, or <code>/mcp</code> inside Claude Code.</p>
		{@render block(claudeCode)}

		<h3>Cursor and other clients that take a URL</h3>
		<p class="small">Add this to the client's MCP settings file (Cursor: <code>~/.cursor/mcp.json</code>) and restart the client.</p>
		{@render block(byUrl)}

		<h3>Claude Desktop and other clients that only take a command</h3>
		<p class="small">
			These need a small bridge program, <code>mcp-remote</code>, which they download with npx (needs Node.js). Add this to the client's MCP
			settings file (Claude Desktop on Windows: <code>%APPDATA%\Claude\claude_desktop_config.json</code>) and restart the client.
		</p>
		{@render block(byCommand)}
	</section>

	<section class="card stack" aria-labelledby="rules-heading">
		<h2 id="rules-heading">Good to know</h2>
		<ul class="points">
			<li>The agent can only reach Postora while it is running, with the window open or in the tray, and only from this PC.</li>
			<li>What an agent schedules is published for real, publicly, at its time. A post without a time goes out right away.</li>
			<li>
				The <strong>Staging</strong> switch at the top holds everything, including what agents schedule. An agent sees that the queue is on hold but
				cannot switch it back.
			</li>
			<li>Agents pass videos by their full path on this PC, such as <code>E:\Shorts\ready\clip.mp4</code>.</li>
		</ul>
	</section>

	<section class="card stack" aria-labelledby="ask-heading">
		<h2 id="ask-heading">Things to ask</h2>
		<ul class="points">
			{#each PROMPTS as prompt (prompt)}
				<li>{prompt}</li>
			{/each}
		</ul>
	</section>

	<section class="card stack" aria-labelledby="tools-heading">
		<h2 id="tools-heading">What the agent can do</h2>
		<p class="muted small">These are the tools Postora offers, with the description the agent reads.</p>
		<dl class="tools">
			{#each data.tools as tool (tool.name)}
				<dt><code>{tool.name}</code></dt>
				<dd class="small">{tool.description}</dd>
			{/each}
		</dl>
	</section>

	<section class="card stack" aria-labelledby="trouble-heading">
		<h2 id="trouble-heading">If it does not work</h2>
		<dl class="tools">
			<dt>The agent says it cannot connect</dt>
			<dd class="small">Start Postora. If you closed the window it is still in the tray; if you chose Quit, open it again from the Start Menu.</dd>
			<dt>Nothing an agent scheduled goes out</dt>
			<dd class="small">Check the switch at the top right. In Staging the queue is on hold; switch to Publishing.</dd>
			<dt>"Video not found" or "Pass an absolute path"</dt>
			<dd class="small">The agent must use the full path of a .mp4, .mov or .m4v file on this PC.</dd>
			<dt>"No connected account"</dt>
			<dd class="small">Connect the account in <a href="/settings">Settings</a>, then ask the agent to list accounts again.</dd>
		</dl>
	</section>
</div>

<style>
	.page {
		max-width: 46rem;
	}

	h3 {
		margin-top: 0.4rem;
	}

	.code {
		display: flex;
		gap: 0.5rem;
		align-items: start;
	}

	pre {
		flex: 1;
		min-width: 0;
		margin: 0;
		padding: 0.6rem 0.8rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-s);
		background: var(--bg);
		overflow-x: auto;
	}

	pre code {
		overflow-wrap: normal;
	}

	.points {
		display: grid;
		gap: 0.5rem;
		padding-left: 1.2rem;
		list-style: disc;
	}

	.tools {
		display: grid;
		gap: 0.2rem;
		margin: 0;
	}

	dt {
		margin-top: 0.5rem;
		font-weight: 600;
	}

	dd {
		margin: 0;
		color: var(--muted);
	}
</style>
