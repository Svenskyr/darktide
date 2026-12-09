<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import favicon from '#lib/assets/favicon.svg';
	import { keepSessionFresh } from '#lib/fatshark.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Renew the signed-in user's Fatshark tokens before they expire, on every page.
	onMount(keepSessionFresh);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}
