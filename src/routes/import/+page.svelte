<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { parsePortalSession, saveSession, takeSignInStarted, type Session } from '#lib/fatshark.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';

	// Read the fragment once, then drop it from the address bar and history.
	const session: Session | null = parsePortalSession(location.hash);
	history.replaceState(history.state, '', '/import');

	// Skip the prompt if this browser started the sign-in from our site.
	const startedHere = session !== null && takeSignInStarted();

	function accept(s: Session) {
		saveSession(s);
		goto('/', { replaceState: true });
	}

	onMount(() => {
		if (session && startedHere) accept(session);
	});
</script>

<svelte:head>
	<title>Sign in · Darktide mission board</title>
</svelte:head>

<main class="center">
	<Card.Root>
		{#if session && startedHere}
			<Card.Header>
				<Card.Title>Signing in…</Card.Title>
				<Card.Description>Signing in as <strong>{session.accountName}</strong>.</Card.Description>
			</Card.Header>
		{:else if session}
			<Card.Header>
				<Card.Title>Sign in</Card.Title>
				<Card.Description>
					Sign in as <strong>{session.accountName}</strong>? Only continue if you just used the sign-in
					bookmark yourself.
				</Card.Description>
			</Card.Header>
			<Card.Footer>
				<Button onclick={() => accept(session)}>Sign in</Button>
				<Button variant="ghost" href="/">Cancel</Button>
			</Card.Footer>
		{:else}
			<Card.Header>
				<Card.Title>No session found</Card.Title>
				<Card.Description>
					No Fatshark session was passed in. Use the sign-in bookmark while you're on the Fatshark
					account portal.
				</Card.Description>
			</Card.Header>
			<Card.Footer>
				<Button variant="outline" href="/">Back to the mission board</Button>
			</Card.Footer>
		{/if}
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
		max-width: 26rem;
	}
</style>
