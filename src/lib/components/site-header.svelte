<script lang="ts">
	import { page } from '$app/state';
	import { clearArmouryCache } from '#lib/armoury.js';
	import { signOut, type Session } from '#lib/fatshark.js';
	import SignInDialog from '#lib/components/sign-in-dialog.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import UserIcon from '@lucide/svelte/icons/user';

	/** `undefined` until the browser has read localStorage. */
	let {
		session = $bindable(),
		onsignout,
		wide = false
	}: {
		session: Session | null | undefined;
		onsignout?: () => void;
		/** Match a page laid out wider than the usual 64rem. */
		wide?: boolean;
	} = $props();

	const links = [
		{ href: '/', label: 'Missions' },
		{ href: '/armoury', label: 'Armoury' }
	];

	function handleSignOut() {
		signOut();
		// Another account may sign in on this browser next; their offers aren't ours to keep.
		clearArmouryCache().catch(() => {});
		session = null;
		onsignout?.();
	}
</script>

<header class="site-header">
	<div class={["container", "header-inner", { wide }]}>
		<nav class="nav">
			<a class="brand" href="/">Darktide</a>
			{#each links as { href, label } (href)}
				<a class="nav-link" {href} aria-current={page.url.pathname === href ? 'page' : undefined}>{label}</a>
			{/each}
		</nav>
		<div class="account">
			{#if session === undefined}
				<Skeleton style="width: 7rem; height: 2.25rem" />
			{:else if session}
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button variant="ghost" {...props}>
								<UserIcon data-icon="inline-start" />
								<span class="account-name">{session?.accountName}</span>
								<ChevronDownIcon data-icon="inline-end" />
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end">
						<DropdownMenu.Group>
							<DropdownMenu.Label>Signed in with Fatshark</DropdownMenu.Label>
						</DropdownMenu.Group>
						<DropdownMenu.Separator />
						<DropdownMenu.Group>
							<DropdownMenu.Item variant="destructive" onSelect={handleSignOut}>
								<LogOutIcon />
								Sign out
							</DropdownMenu.Item>
						</DropdownMenu.Group>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{:else}
				<SignInDialog />
			{/if}
		</div>
	</div>
</header>

<style>
	.container {
		width: 100%;
		max-width: 64rem;
		margin-inline: auto;
		padding-inline: 1rem;
	}
	.container.wide {
		max-width: 96rem;
	}
	.site-header {
		position: sticky;
		top: 0;
		z-index: 10;
		border-bottom: 1px solid var(--border);
		background: color-mix(in oklab, var(--background) 90%, transparent);
		backdrop-filter: blur(8px);
	}
	.header-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		height: 3.5rem;
	}
	.nav {
		display: flex;
		align-items: center;
		gap: 1.25rem;
	}
	.brand {
		font-size: 1rem;
		font-weight: 600;
		text-decoration: none;
	}
	.nav-link {
		color: var(--muted-foreground);
		font-size: 0.875rem;
		text-decoration: none;
	}
	.nav-link:hover,
	.nav-link[aria-current='page'] {
		color: var(--foreground);
	}
	.account-name {
		max-width: 12rem;
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
