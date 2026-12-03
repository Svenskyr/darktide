<script lang="ts">
	import { page } from '$app/state';
	import { bookmarkletHref, loadSession, signOut, validSession, type Session } from '#lib/fatshark.js';
	import type { BoardSnapshot, RefreshResult } from '../../workers/board/src/index.js';

	let session = $state<Session | null>(null);
	let board = $state<BoardSnapshot | null>(null);
	let message = $state('');

	$effect(() => {
		session = loadSession();
		fetch('/api/missions')
			.then((r) => r.json() as Promise<BoardSnapshot>)
			.then((b) => (board = b));
	});

	async function refreshBoard() {
		message = 'Refreshing…';
		try {
			let s = await validSession();
			let res = s && (await postRefresh(s));
			// The token may have been revoked before it expired: refresh once and retry.
			if (res && (res.status === 401 || res.status === 403)) {
				s = await validSession({ force: true });
				res = s && (await postRefresh(s));
			}
			session = s;
			if (!res) {
				message = 'Your session has ended. Log in again.';
				return;
			}
			const result = (await res.json()) as RefreshResult;
			board = result.board;
			message = result.status === 'rejected' ? `Fatshark rejected the request (HTTP ${res.status}).` : `Result: ${result.status}`;
		} catch (e) {
			message = `Refresh failed: ${e instanceof Error ? e.message : String(e)}`;
		}
	}

	function postRefresh(s: Session) {
		return fetch('/api/missions/refresh', {
			method: 'POST',
			headers: { authorization: `Bearer ${s.accessToken}` }
		});
	}
</script>

<h1>Darktide</h1>

{#if session}
	<p>
		Signed in as <strong>{session.accountName}</strong>.
		<button onclick={() => { signOut(); session = null; }}>Sign out</button>
	</p>
	<button onclick={refreshBoard}>Refresh mission board</button>
{:else}
	<p>To sign in:</p>
	<ol>
		<li>Drag <a href={bookmarkletHref(page.url.origin)}>Darktide sign-in</a> to your bookmarks bar.</li>
		<li>Sign in on the <a href="https://accounts.atoma.cloud/" target="_blank" rel="noreferrer">Fatshark account portal</a>.</li>
		<li>While on the portal, click the bookmark. It brings you back here, signed in.</li>
	</ol>
{/if}

{#if message}<p>{message}</p>{/if}

{#if board}
	<p>
		{board.missions.length} missions.
		{board.fetchedAt ? `Last fetched ${new Date(board.fetchedAt).toLocaleTimeString()}.` : 'Never fetched.'}
	</p>
{/if}
