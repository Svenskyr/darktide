<script lang="ts">
	import { onMount } from 'svelte';
	import { validSession, type Session } from '#lib/fatshark.js';
	import {
		bonuses,
		circumstanceTags,
		difficulty,
		finalExpiry,
		formatAgo,
		formatDuration,
		formatExpiry,
		formatNumber,
		isActive,
		isJoinable,
		isShownMission,
		mapName,
		missionType,
		mmtCommand,
		mmtImportCommand,
		sideMissionName,
		type Bonus
	} from '#lib/missions.js';
	import { emptyFilters, isEmpty, loadFilters, matches, saveFilters, type MissionFilters } from '#lib/mission-filters.js';
	import MissionFiltersPanel from '#lib/components/mission-filters.svelte';
	import SignInDialog from '#lib/components/sign-in-dialog.svelte';
	import { auth, loadAuth, onSignOut } from '#lib/session.svelte.js';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Empty from '#lib/components/ui/empty/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { Table } from '#lib/components/ui/table/index.js';
	import CheckIcon from '@lucide/svelte/icons/check';
	import AlertCircleIcon from '@lucide/svelte/icons/circle-alert';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import ScrollTextIcon from '@lucide/svelte/icons/scroll-text';
	import ServerOffIcon from '@lucide/svelte/icons/server-off';
	import type { BoardSnapshot, RefreshResult } from '../../../workers/board/src/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Server-rendered board, replaced after each refresh.
	let board = $derived<BoardSnapshot | null>(data.board);
	/** The board Worker couldn't be reached on the last load or poll. */
	let unavailable = $derived(data.boardUnavailable);
	let refreshing = $state(false);
	let notice = $state<{ kind: 'info' | 'error'; text: string } | null>(null);
	let now = $state(Date.now());

	/** `undefined` until the browser has read localStorage, so the server render shows every mission. */
	let filters = $state<MissionFilters | undefined>(undefined);
	$effect(() => {
		if (filters) saveFilters($state.snapshot(filters));
	});

	// Browser-only setup: the session and filters live in localStorage.
	onMount(() => {
		loadAuth();
		const stopSignOut = onSignOut(() => (notice = null));
		filters = loadFilters();
		now = Date.now();
		const timer = setInterval(() => (now = Date.now()), 15_000);
		// The server fetches from Fatshark on its own, so pick up its board while the tab is visible.
		const poll = setInterval(() => {
			if (document.visibilityState === 'visible' && !refreshing) reloadBoard();
		}, BOARD_POLL_MS);
		return () => {
			clearInterval(timer);
			clearInterval(poll);
			stopSignOut();
		};
	});

	const BOARD_POLL_MS = 60_000;

	async function reloadBoard() {
		try {
			const res = await fetch('/api/missions');
			if (res.ok) {
				board = (await res.json()) as BoardSnapshot;
				unavailable = false;
			} else {
				unavailable = true;
			}
		} catch {
			// Probably offline rather than the board being down: keep the board we have; the next poll tries again.
		}
	}

	// The stored board is pruned when it's fetched, so drop missions that can't be joined since.
	// Most time left first, so expired missions sink to the bottom.
	let missions = $derived(
		board?.missions
			.filter((m) => isShownMission(m) && isJoinable(m, now))
			.sort((a, b) => Number(b.expiry) - Number(a.expiry)) ?? []
	);
	let activeCount = $derived(missions.filter((m) => isActive(m, now)).length);

	/** The command last copied, shown as "Copied" on its button for a moment. */
	let copied = $state<string | null>(null);
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;
	async function copy(command: string) {
		try {
			await navigator.clipboard.writeText(command);
		} catch {
			notice = { kind: 'error', text: `Couldn't copy to the clipboard. The command is: ${command}` };
			return;
		}
		copied = command;
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => (copied = null), 1500);
	}

	let shown = $derived(filters ? missions.filter((m) => matches(m, filters!, now)) : missions);

	async function refreshBoard() {
		refreshing = true;
		notice = null;
		try {
			let s = await validSession();
			let res = s && (await postRefresh(s));
			// The token may have been revoked before it expired: refresh once and retry.
			if (res && (res.status === 401 || res.status === 403)) {
				s = await validSession({ force: true });
				res = s && (await postRefresh(s));
			}
			auth.session = s;
			if (!res) {
				notice = { kind: 'error', text: 'Your Fatshark session has ended. Sign in again to refresh the board.' };
				return;
			}
			if (res.status === 503) {
				unavailable = true;
				return;
			}
			const result = (await res.json()) as RefreshResult;
			board = result.board;
			unavailable = false;
			notice = describe(result, res.status);
		} catch (e) {
			notice = { kind: 'error', text: `Refresh failed: ${e instanceof Error ? e.message : String(e)}` };
		} finally {
			refreshing = false;
		}
	}

	function describe(result: RefreshResult, httpStatus: number): typeof notice {
		switch (result.status) {
			case 'refreshed':
				return null;
			case 'fresh':
				return { kind: 'info', text: 'The board was updated less than a minute ago.' };
			case 'backoff':
				return { kind: 'info', text: 'A refresh failed a moment ago. Try again in a few seconds.' };
			case 'rejected':
				return { kind: 'error', text: `Fatshark rejected the request (HTTP ${httpStatus}).` };
		}
	}

	function postRefresh(s: Session) {
		return fetch('/api/missions/refresh', {
			method: 'POST',
			headers: { authorization: `Bearer ${s.accessToken}` }
		});
	}

</script>

<svelte:head>
	<title>Darktide mission board</title>
</svelte:head>

{#snippet reward(base: number, extra: Bonus[])}
	{formatNumber(base)}
	{#each extra as b (b.source)}
		<span class="bonus">+{formatNumber(b.amount)} {b.source}</span>
	{/each}
{/snippet}

<main class="container main">
	{#if unavailable && board}
		<Alert.Root variant="destructive">
			<ServerOffIcon />
			<Alert.Title>Mission board unavailable</Alert.Title>
			<Alert.Description>
				The mission board service can't be reached right now, so these missions may be out of date. This page
				tries again every minute.
			</Alert.Description>
		</Alert.Root>
	{/if}
	{#if notice}
		<Alert.Root variant={notice.kind === 'error' ? 'destructive' : 'default'}>
			<AlertCircleIcon />
			<Alert.Description>{notice.text}</Alert.Description>
		</Alert.Root>
	{/if}

	<div class="layout">
		{#if filters && missions.length}
			<aside class="sidebar">
				<MissionFiltersPanel bind:filters {missions} {now} />
			</aside>
		{/if}

		<Card.Root class="board">
			<Card.Header>
				<Card.Title>Mission board</Card.Title>
				<Card.Description>
					{#if !board}
						{unavailable ? 'The mission board service is unavailable.' : "The mission board couldn't be loaded."}
					{:else}
						{activeCount} active, {missions.length - activeCount} expired
						{#if shown.length < missions.length}({shown.length} shown){/if} ·
						{board.fetchedAt ? `updated ${formatAgo(now - board.fetchedAt)}` : 'never updated'}
					{/if}
				</Card.Description>
				{#if auth.session}
					<Card.Action>
						<Button variant="outline" size="sm" onclick={refreshBoard} disabled={refreshing}>
							{#if refreshing}
								<Spinner data-icon="inline-start" />
							{:else}
								<RefreshCwIcon data-icon="inline-start" />
							{/if}
							Refresh
						</Button>
					</Card.Action>
				{/if}
			</Card.Header>

			<Card.Content>
				{#if !board && unavailable}
					<Empty.Root>
						<Empty.Header>
							<Empty.Media><ServerOffIcon /></Empty.Media>
							<Empty.Title>Mission board unavailable</Empty.Title>
							<Empty.Description>
								The board service can't be reached right now. This page tries again every minute.
							</Empty.Description>
						</Empty.Header>
					</Empty.Root>
				{:else if missions.length === 0}
					<Empty.Root>
						<Empty.Header>
							<Empty.Media><ScrollTextIcon /></Empty.Media>
							<Empty.Title>No missions on the board</Empty.Title>
							<Empty.Description>
								{#if auth.session}
									Refresh to fetch the current missions from Fatshark.
								{:else}
									The board updates every few minutes. Anyone signed in with a Fatshark account can
									also refresh it for everyone.
								{/if}
							</Empty.Description>
						</Empty.Header>
						{#if auth.session === null}
							<Empty.Content><SignInDialog label="Sign in to refresh" variant="outline" /></Empty.Content>
						{/if}
					</Empty.Root>
				{:else if shown.length === 0}
					<Empty.Root>
						<Empty.Header>
							<Empty.Media><ScrollTextIcon /></Empty.Media>
							<Empty.Title>No missions match your filters</Empty.Title>
							<Empty.Description>
								{missions.length} {missions.length === 1 ? 'mission is' : 'missions are'} hidden.
							</Empty.Description>
						</Empty.Header>
						{#if filters && !isEmpty(filters)}
							<Empty.Content>
								<Button variant="outline" size="sm" onclick={() => (filters = emptyFilters())}>
									Clear filters
								</Button>
							</Empty.Content>
						{/if}
					</Empty.Root>
				{:else}
					<Table>
						<thead>
							<tr>
								<th>Mission</th>
								<th>Difficulty</th>
								<th data-align="end">Credits</th>
								<th data-align="end">XP</th>
								<th data-align="end" title="When the mission leaves the mission board">Off board</th>
								<th data-align="end" title="When the mission can no longer be joined with /mmt">Final expiry</th>
								<th><span class="sr-only">MMT commands</span></th>
							</tr>
						</thead>
						<tbody>
							{#each shown as m (m.id)}
								{@const startsIn = Number(m.start) - now}
								{@const type = missionType(m.map)}
								{@const side = sideMissionName(m.sideMission)}
								{@const active = isActive(m, now)}
								<tr>
									<td class="mission-cell">
										<div class="mission">
											<span class="map">{mapName(m.map)}</span>
											{#if type}<span class="muted">{type}</span>{/if}
											<span class="tags">
												{#each circumstanceTags(m.circumstance) as tag (tag)}
													<Badge variant="secondary">{tag}</Badge>
												{/each}
												{#if side}
													<Badge variant="outline">{side}</Badge>
												{/if}
											</span>
										</div>
									</td>
									<td>{difficulty(m)}</td>
									<td data-align="end">{@render reward(m.credits, bonuses(m, 'credits'))}</td>
									<td data-align="end">{@render reward(m.xp, bonuses(m, 'xp'))}</td>
									<td data-align="end" class="time">
										{#if startsIn > 0}
											<span class="muted">starts in {formatDuration(startsIn)}</span>
										{:else}
											<Badge variant={active ? 'default' : 'outline'}>{active ? 'Active' : 'Expired'}</Badge>
											<span class={['countdown', { muted: !active }]}>{formatExpiry(m, now)}</span>
										{/if}
									</td>
									<td data-align="end" class="time">{formatDuration(finalExpiry(m) - now)}</td>
									<td>
										<div class="mmt">
											{#each [['Copy', mmtCommand(m)], ['Import', mmtImportCommand(m)]] as [label, command] (label)}
												<Button variant="outline" size="sm" title={command} onclick={() => copy(command)}>
													{#if copied === command}
														<CheckIcon data-icon="inline-start" />Copied
													{:else}
														{label}
													{/if}
												</Button>
											{/each}
										</div>
									</td>
								</tr>
							{/each}
						</tbody>
					</Table>
				{/if}
			</Card.Content>
		</Card.Root>
	</div>
</main>

<style>
	.container {
		width: 100%;
		max-width: 96rem;
		margin-inline: auto;
		padding-inline: 1rem;
	}

	.main {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding-block: 1.5rem 3rem;
	}

	/* Filters beside the board where the table still fits next to them, above it otherwise. */
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
		align-items: start;
	}
	@media (min-width: 80rem) {
		.layout {
			grid-template-columns: 15rem minmax(0, 1fr);
		}
		.sidebar {
			position: sticky;
			top: 4.5rem;
			max-height: calc(100vh - 5.5rem);
			overflow-y: auto;
		}
	}
	/* Spans both columns when there's no sidebar. */
	.layout > :global(.board:only-child) {
		grid-column: 1 / -1;
	}
	.sidebar {
		padding: 1rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-xl);
		background: var(--card);
	}
	/* Let the mission's name and tags wrap rather than widen the table. */
	.mission-cell {
		min-width: 13rem;
	}

	.mission {
		white-space: normal;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.map {
		font-weight: 500;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}
	.bonus {
		display: block;
		color: var(--muted-foreground);
		font-size: 0.75rem;
	}
	.time {
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.countdown {
		display: inline-block;
		min-width: 3.25rem;
	}
	.mmt {
		display: flex;
		justify-content: flex-end;
		gap: 0.25rem;
	}
	.muted {
		color: var(--muted-foreground);
	}
</style>
