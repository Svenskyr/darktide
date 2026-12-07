/**
 * How long after its `expiry` a mission can still be joined with `/mmt`. It
 * leaves the in-game board at `expiry`, but players can MMT into it for about
 * this long afterwards. Kept in its own module so the app can import it without
 * pulling in `cloudflare:workers`.
 */
export const MMT_WINDOW_MS = 160 * 60_000;
