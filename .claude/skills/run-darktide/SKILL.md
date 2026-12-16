---
name: run-darktide
description: Run, start, drive and screenshot the darktide site (SvelteKit on Cloudflare; mission board, armoury, damage calculator). Use when asked to run the dev server, take a screenshot of a page, click through the calculator, check a UI change works in the real app, call src/lib damage/breakpoint code directly, or run the tests and checks.
---

The site is a SvelteKit app run with `bun run dev` (Vite, port 5173). An agent drives it with
`.claude/skills/run-darktide/driver.ts`. The driver starts the installed Edge/Chrome headless and controls it through
the DevTools protocol using Bun's built-in WebSocket, so it needs no npm packages, Playwright or chromium-cli. Paths are relative
to the repo root. Verified on Windows 10 with Git Bash, Bun 1.4.5, Vite 8.4.1 and Edge.

## Setup

```bash
bun install
```

`.dev.vars` must exist with `BOARD_ADMIN_SECRET=<anything>` (see README). Vite reads it on start ("Using secrets defined in .dev.vars").

## Start the dev server

**Check first: the user often has one running already.** Vite 8 refuses to start a second dev server for the same project, so reuse theirs:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:5173/calculator   # 200 = already up, use it
```

If nothing is listening, start it in the background (Bash tool `run_in_background`) and poll:

```bash
bun run dev > dev.log 2>&1        # run_in_background
timeout 60 bash -c 'until curl -sf -o /dev/null http://localhost:5173/calculator; do sleep 1; done'
```

A cold start takes about 12s, because it re-optimizes dependencies. If you need your own server next to the user's, start one on another port:

```bash
bun run dev --port 5174 --strictPort --bypass-lock     # then BASE=http://localhost:5174 for the driver
```

Stop only the server you started, by the PID listening on its port (Windows): `netstat -ano | grep -E ":5174 .*LISTENING"`
then `taskkill //PID <pid> //T //F`. Never kill the 5173 server if you didn't start it.

## Drive it (agent path)

Pipe commands to the driver, one per line. Screenshots go to `$SHOTS` (default `$TMPDIR/darktide-shots`). Use the
session scratchpad. Each run starts a fresh browser and takes about 4s.

```bash
SHOTS="<scratchpad>/shots" bun .claude/skills/run-darktide/driver.ts <<'EOF'
nav /calculator
wait-for text=Breakpoints
select select[aria-label=Class] zealot
wait-for text=Zealot ·
click-text Add hit
click-text Add hit
wait-for text=Dead at 2
sleep 400
url
screenshot flow
screenshot chain main > :last-child > section:last-child
console
EOF
```

Then **Read the PNG** to look at it. The run exits 1 if any command printed `ERR`.

| command | what it does |
|---|---|
| `nav <path\|url>` | go to `$BASE`+path (default `http://localhost:5173`) and wait for load |
| `wait-for text=<t>` / `wait-for <css>` | poll for up to 15s for page text or a selector |
| `click <css>` / `click-text <text>` | click the first match, or the innermost button/a/label/option with that exact text |
| `fill <css> <value>` / `select <css> <value>` | set the value and fire `input` and `change` (Svelte `bind:value` picks it up) |
| `eval <js>` | run JS in the page and print the result as JSON (`await` and `return` work) |
| `text [css]` | innerText, cut at 4000 chars |
| `screenshot [name] [css]` | full-page PNG, or a crop to one element |
| `viewport <w> <h>` | default 1400x900 |
| `console` | console errors and exceptions so far. The favicon.ico 404 is always there and harmless |
| `sleep <ms>`, `url`, `help` | |

Useful calculator selectors: the class `<select aria-label=Class>`. `main > aside.build` holds the
class, weapons (primary and secondary), buffs and target sections. The Melee/Ranged toggle in the results header picks the weapon the results are for. `main > .results` holds the damage profiles, breakpoints and hit chain, in that order.
The build state is in the URL as `?b=<base64url JSON>`, so `eval JSON.parse(atob(new URL(location).searchParams.get('b').replace(/-/g,'+').replace(/_/g,'/')))`
reads it, and `nav /calculator?b=...` loads a build. The URL updates on a 250 ms debounce, so `sleep 400` after a change before you read it.

## Call lib code directly (most PRs touch only this)

Damage maths, breakpoints, buffs and talent trees are plain TS in `src/lib`. You can import them with Bun without the app:

```bash
bun -e "
import { weaponAttackList, profileSummary } from './src/lib/breakpoints.ts';
import { weaponStatIds } from './src/lib/weapon-stats.ts';
const m = 'combatsword_p1_m1';
const atks = weaponAttackList(m, weaponStatIds(m).map(id => ({ id, value: 0.8 })));
for (const a of atks) console.log(a.label, JSON.stringify(profileSummary(a)).slice(0, 120));
"
```

## Test and check

```bash
bun test          # 174 tests across 18 files, about 0.2s
bun run check     # svelte-kit sync + svelte-check, about 17s; expect 0 errors 0 warnings
```

## Gotchas

- **`Found another Vite dev process for this project at http://localhost:5173/`**: Vite 8 has a command lock. Use
  the running server, or add `--port 5174 --strictPort --bypass-lock`. A second server re-optimizes the shared deps
  cache in `node_modules/.vite`. The user's server kept serving afterwards.
- **Sticky header and sidebar in full-page shots.** CDP's `captureBeyondViewport` paints sticky elements at the
  current scroll offset, halfway down the image, after any click that scrolled. The driver instead scrolls to the top and
  grows the viewport to the document height. That height has to be re-measured, because the breakpoint table's
  `.scroll` box is sized from the viewport and grows with it. Keep that logic if you edit `screenshot`.
- **`main section:last-of-type` matches the sidebar's Target section**, not the hit chain, because `:last-of-type` applies per parent.
  Use `main > :last-child > section:last-child`.
- **The calculator renders only in the browser** (`export const ssr = false`), so `curl` returns an empty shell. Use the driver
  and `wait-for text=Breakpoints`.
- **`/` with no board Worker** renders "No missions on the board · never updated" without errors. `bun run dev:board`
  (not exercised here) supplies the Durable Object. `/armoury` needs a real Fatshark sign-in, so treat it as out of reach.
- **The floating Svelte devtools button** (bottom left) shows up in screenshots in dev. Ignore it.
- **Git Bash mangles `/`-leading args** such as `curl -w "/path"` and `taskkill /PID`. Write `taskkill //PID`.
- The driver looks for Edge or Chrome at the usual Windows, Linux and macOS paths. Set `BROWSER=/path/to/chrome` otherwise
  (only the Edge path was run). Set `CDP_PORT` if 9333 is taken.
