# Darktide mission board

A SvelteKit site on Cloudflare Workers that shows the current Warhammer 40,000: Darktide mission board, and lets signed-in players browse their armoury offers.

- **Mission board** (`/`): the live board, with filters (difficulty, mission type, map, modifiers, side mission and more), and copyable `/mmt` commands for joining missions. Anyone can view it.
- **Armoury** (`/armoury`): each character's store offers, with filters for weapon stat spreads and curio blessings. Needs a Fatshark sign-in.
- **Admin** (`/admin/board`): sets up the account the server polls the board with. Nothing links to it.

## How it fits together

There are two Workers:

- **The app** (`wrangler.jsonc`): the SvelteKit site, built with `@sveltejs/adapter-cloudflare`.
- **The board** (`workers/board`): defines the `MissionBoard` Durable Object, which stores the shared board. The app binds to it through `script_name`. `workers/board/src/index.ts` explains why it's a separate Worker.

The board is fetched from Fatshark in two ways:

- **With the server account.** A dedicated Fatshark account is seeded once through `/admin/board`. After that, any visit that finds the board more than two minutes old fetches it again. An alarm renews the account's tokens before they expire, so the board keeps working when nobody visits. If renewals keep failing, or Fatshark rejects the account, the board Worker posts to a Discord webhook.
- **With a visitor's token.** A signed-in visitor can trigger a refresh, and their token is used for that one request. The server never stores or logs visitor tokens.

### Signing in

Fatshark's login only redirects back to its own account portal, so sign-in goes through a bookmarklet:

1. Sign in on the Fatshark account portal.
2. Click the bookmarklet there.
3. It sends the portal's saved session to `/import` in the URL fragment, which the browser never sends to a server.

The session then stays in the browser's `localStorage`.

## Developing

Install dependencies:

```sh
bun install
```

Create `.dev.vars` for the app and `workers/board/.dev.vars` for the board Worker:

```sh
# .dev.vars
BOARD_ADMIN_SECRET=any-local-secret

# workers/board/.dev.vars (optional locally: without it, alerts are skipped)
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
```

Run the board Worker and the app in two terminals:

```sh
bun run dev:board
bun run dev
```

### Checks

```sh
bun run check   # wrangler types check + svelte-check
bun test        # unit tests in src/lib
```

After changing either `wrangler.jsonc`, run `bun run gen` to regenerate the `worker-configuration.d.ts` files. `check` and `build` fail while they're out of date.

## Deploying

On a fresh setup, deploy the board Worker first so the app's binding resolves:

```sh
bunx wrangler secret put DISCORD_WEBHOOK_URL -c workers/board/wrangler.jsonc
bun run deploy:board

bunx wrangler secret put BOARD_ADMIN_SECRET
bun run build
bunx wrangler deploy
```

### Seeding the server account

1. Open `/admin/board` and drag its admin bookmarklet to your bookmarks bar.
2. Sign in to the Fatshark account portal with a **dedicated** account. Refresh tokens rotate, so if anyone else uses the same session (including signing in to this site with it), one side breaks the other.
3. Click the admin bookmarklet. It brings you back to `/admin/board` with the session.
4. Enter `BOARD_ADMIN_SECRET` and seed the account.

Reseed the same way whenever the Discord alert reports that the account was rejected.
