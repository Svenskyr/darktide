<script lang="ts">
	// Admin page for the shared board's server account. Nothing links here.
	//
	// The admin bookmark below works like the sign-in bookmark but lands here, so
	// the portal session goes to the server instead of this browser. Use a
	// dedicated Fatshark account, and never sign in to the site with it:
	// refresh tokens rotate, so two users of one session break each other.
	import { page } from '$app/state';
	import { bookmarkletHref, parsePortalSession, type Session } from '#lib/fatshark.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import type { ServerAccountStatus } from '../../../../workers/board/src/index.js';

	// Read the fragment once, then drop it from the address bar and history.
	const session: Session | null = parsePortalSession(location.hash);
	history.replaceState(history.state, '', '/admin/board');

	let secret = $state('');
	let busy = $state(false);
	let message = $state<{ kind: 'info' | 'error'; text: string } | null>(null);
	/** `undefined` until checked; `null` if no account is set up. */
	let status = $state<ServerAccountStatus | null | undefined>(undefined);

	async function call(method: 'GET' | 'PUT' | 'DELETE', body?: unknown): Promise<Response | null> {
		busy = true;
		message = null;
		try {
			const res = await fetch('/api/admin/board-account', {
				method,
				headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
				body: body === undefined ? undefined : JSON.stringify(body)
			});
			if (res.status === 401) {
				message = { kind: 'error', text: 'Wrong admin secret.' };
				return null;
			}
			return res;
		} catch (e) {
			message = { kind: 'error', text: `Request failed: ${e instanceof Error ? e.message : String(e)}` };
			return null;
		} finally {
			busy = false;
		}
	}

	async function checkStatus() {
		const res = await call('GET');
		if (!res) return;
		if (!res.ok) {
			message = { kind: 'error', text: `Status check failed (HTTP ${res.status}).` };
			return;
		}
		status = ((await res.json()) as { account: ServerAccountStatus | null }).account;
	}

	async function seed(s: Session) {
		const res = await call('PUT', { refreshToken: s.refreshToken });
		if (!res) return;
		if (res.ok) {
			status = ((await res.json()) as { account: ServerAccountStatus }).account;
			message = {
				kind: 'info',
				text: `The board now fetches missions as ${s.accountName}. Close the portal tab without signing out there.`
			};
		} else if (res.status === 400) {
			message = { kind: 'error', text: 'Fatshark rejected this session. Sign in on the portal again.' };
		} else {
			message = { kind: 'error', text: `Seeding failed (HTTP ${res.status}).` };
		}
	}

	async function forget() {
		const res = await call('DELETE');
		if (!res) return;
		if (res.ok) {
			status = null;
			message = { kind: 'info', text: 'Server account removed. The board only updates when signed-in visitors refresh it.' };
		} else {
			message = { kind: 'error', text: `Removing failed (HTTP ${res.status}).` };
		}
	}

	const formatTime = (ms: number | null) => (ms ? new Date(ms).toLocaleString() : '—');
</script>

<svelte:head>
	<title>Board admin · Darktide mission board</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="center">
	<Card.Root>
		<Card.Header>
			<Card.Title>Board server account</Card.Title>
			<Card.Description>
				{#if session}
					Use <strong>{session.accountName}</strong> to fetch missions for the shared board? Only use a dedicated
					account, and don't sign in to this site with it.
				{:else}
					To set up an account, drag the admin bookmark to your bookmarks bar, sign in on the Fatshark portal with
					the dedicated account, then click the bookmark there.
				{/if}
			</Card.Description>
		</Card.Header>
		<Card.Content class="admin-content">
			{#if !session}
				<div class="admin-row">
					<Button variant="outline" size="sm" href={bookmarkletHref(page.url.origin, { path: '/admin/board' })} draggable="true">
						Darktide board admin
					</Button>
					<Button variant="outline" size="sm" href="https://accounts.atoma.cloud/" target="_blank" rel="noreferrer">
						Open the portal
					</Button>
				</div>
			{/if}

			<label>
				Admin secret
				<input type="password" bind:value={secret} autocomplete="off" />
			</label>

			{#if status}
				<dl>
					<dt>Account</dt>
					<dd>{status.accountName}</dd>
					<dt>State</dt>
					<dd>{status.state === 'ok' ? 'OK' : 'Dead: set it up again'}</dd>
					<dt>Last renewal</dt>
					<dd>{formatTime(status.renewedAt)}</dd>
					<dt>Next renewal</dt>
					<dd>{formatTime(status.nextRenewalAt)}</dd>
					{#if status.lastError}
						<dt>Last error</dt>
						<dd>{status.lastError}</dd>
					{/if}
				</dl>
			{:else if status === null}
				<p>No server account is set up.</p>
			{/if}

			{#if message}
				<p class={message.kind}>{message.text}</p>
			{/if}
		</Card.Content>
		<Card.Footer class="admin-row">
			{#if session}
				<Button onclick={() => seed(session)} disabled={busy || !secret}>Use for the board</Button>
			{/if}
			<Button variant="outline" onclick={checkStatus} disabled={busy || !secret}>Check status</Button>
			{#if status}
				<Button variant="ghost" onclick={forget} disabled={busy || !secret}>Remove</Button>
			{/if}
		</Card.Footer>
	</Card.Root>
</main>

<style>
	.center {
		display: grid;
		place-items: center;
		min-height: 100dvh;
		padding: 1rem;
	}
	.center > :global(.card) {
		width: 100%;
		max-width: 30rem;
	}
	:global(.admin-content) {
		display: grid;
		gap: 1rem;
	}
	:global(.admin-row) {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	label {
		display: grid;
		gap: 0.375rem;
		font-size: 0.875rem;
	}
	input {
		padding: 0.375rem 0.5rem;
		border: 1px solid var(--border);
		border-radius: calc(var(--radius) - 2px);
		background: transparent;
	}
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.25rem 1rem;
		margin: 0;
		font-size: 0.875rem;
	}
	dt {
		color: var(--muted-foreground);
	}
	dd {
		margin: 0;
	}
	p {
		margin: 0;
		font-size: 0.875rem;
	}
	.error {
		color: var(--destructive);
	}
</style>
