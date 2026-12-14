# Darktide site

SvelteKit 5 (runes forced on, remote functions enabled) + Vite, deployed to Cloudflare Workers. Bun is the package manager, test runner and script runner. Not `Bun.serve()`: the app is served by Vite in dev and by the Cloudflare adapter in production. See README.md for how the app is put together.

## Commands

- `bun install`, `bun run <script>`, `bunx <pkg>` (not npm/npx)
- `bun run dev`: dev server on port 5173 (needs `.dev.vars`, see README)
- `bun test`: unit tests in `src/lib` (`*.test.ts`, `bun:test`)
- `bun run check`: svelte-check type check
- To run the app, take screenshots or drive the calculator, use the `run-darktide` skill (headless only)

## Map

Pages (`src/routes`):
- `(site)/`: mission board · `(site)/armoury`: store offers (needs Fatshark sign-in) · `(site)/calculator`: damage calculator
- `admin/board`, `api/admin/*`: server board account · `api/missions`: board API · `import`: sign-in bookmarklet target

`src/lib`:
- Damage calculator engine: `damage.ts`, `damage/` (calculate, power-level, stats, settings), `breakpoints.ts`, `buffs.ts`, `debuffs.ts`, `enemies.ts`, `weapon-attacks.ts`, `weapon-stats.ts`
- Calculator state and builds: `calculator-state.ts`, `calculator-profiles.ts`, `build-code.ts`, `talent-tree.ts`, `talent-tree-shapes.ts`, `archetypes.ts`
- UI: `components/calculator/*` (calculator), `components/ui/*` (shadcn-svelte, see the `shadcn-svelte` skill), other `components/*.svelte`
- Armoury and board: `armoury*.ts`, `stat-breakdown.ts` (what each weapon stat does, for the stat hover cards), `mission-filters.ts`, `fatshark.ts` (Fatshark API), `session.svelte.ts`, `idb.ts`
- `data/*.json`: generated game data. Don't edit by hand.

Other:
- `scripts/*.ts` + `*.lua`: regenerate `src/lib/data/*.json` from `REFERENCES/Darktide-Source-Code` (`bun scripts/<name>.ts`, needs LuaJIT on PATH). `*-fixture.lua` produce the `*.fixture.json` test fixtures.
- `workers/board`: separate Worker with the `MissionBoard` Durable Object (`bun run dev:board`, `bun run deploy:board`)
- `REFERENCES/`: game source checkout, talent text dump, talent tree screenshots. Read-only reference material.
