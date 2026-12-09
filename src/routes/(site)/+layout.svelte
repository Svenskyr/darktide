<script lang="ts">
	import { onMount } from 'svelte';
	import SiteHeader from '#lib/components/site-header.svelte';
	import { loadAuth } from '#lib/session.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// The session lives in localStorage, so it's read once the page is in the browser.
	onMount(loadAuth);
</script>

<SiteHeader />

{@render children()}
