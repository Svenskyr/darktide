<script lang="ts">
	import { goto } from '$app/navigation';
	import { parsePortalSession, saveSession, type Session } from '#lib/fatshark.js';

	// Read the fragment once, then drop it from the address bar and history.
	const session: Session | null = parsePortalSession(location.hash);
	history.replaceState(history.state, '', '/import');

	function accept(s: Session) {
		saveSession(s);
		goto('/', { replaceState: true });
	}
</script>

<h1>Sign in</h1>
{#if session}
	<p>Sign in as <strong>{session.accountName}</strong>?</p>
	<button onclick={() => accept(session)}>Sign in</button>
	<a href="/">Cancel</a>
{:else}
	<p>No Fatshark session was passed in. Use the bookmark on the Fatshark account portal.</p>
	<p><a href="/">Back to the home page</a></p>
{/if}
