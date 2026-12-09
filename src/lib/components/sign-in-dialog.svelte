<script lang="ts">
	import { page } from '$app/state';
	import { bookmarkletHref, markSignInStarted } from '#lib/fatshark.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import BookmarkIcon from '@lucide/svelte/icons/bookmark';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import LogInIcon from '@lucide/svelte/icons/log-in';

	let { label = 'Sign in', variant = 'default' }: { label?: string; variant?: 'default' | 'outline' } =
		$props();
</script>

<Dialog.Root>
	<Dialog.Trigger>
		{#snippet child({ props })}
			<Button {variant} {...props}>
				<LogInIcon data-icon="inline-start" />
				{label}
			</Button>
		{/snippet}
	</Dialog.Trigger>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Sign in with Fatshark</Dialog.Title>
			<Dialog.Description>
				Fatshark only lets you sign in on its own portal. A bookmark carries your session from there
				to this site. It stays in this browser.
			</Dialog.Description>
		</Dialog.Header>

		<ol class="steps">
			<li>
				<span>Drag one of these buttons to your bookmarks bar:</span>
				<div class="bookmarks">
					<Button variant="outline" size="sm" href={bookmarkletHref(page.url.origin)} draggable="true">
						<BookmarkIcon data-icon="inline-start" />
						Darktide sign-in
					</Button>
					<Button
						variant="outline"
						size="sm"
						href={bookmarkletHref(page.url.origin, { quiet: true })}
						draggable="true"
					>
						<BookmarkIcon data-icon="inline-start" />
						Darktide sign-in (quick)
					</Button>
				</div>
				<span class="hint">
					The quick one skips the pop-ups: it opens the portal if you're elsewhere, and does nothing on the
					portal until you've signed in.
				</span>
			</li>
			<li>
				<span>Sign in on the Fatshark account portal.</span>
				<Button
					variant="outline"
					size="sm"
					href="https://accounts.atoma.cloud/"
					onclick={markSignInStarted}
					target="_blank"
					rel="noreferrer"
				>
					Open the portal
					<ExternalLinkIcon data-icon="inline-end" />
				</Button>
			</li>
			<li>
				<span>While on the portal, click the bookmark. It brings you back here, signed in.</span>
			</li>
		</ol>
	</Dialog.Content>
</Dialog.Root>

<style>
	.steps {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding-inline-start: 1.25rem;
	}
	.steps li {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.5rem;
	}
	.bookmarks {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.hint {
		color: var(--muted-foreground);
		font-size: 0.875rem;
	}
	.steps li::marker {
		color: var(--muted-foreground);
		font-weight: 500;
	}
</style>
