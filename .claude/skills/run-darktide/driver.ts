// Headless-browser driver for the darktide site. No dependencies: it starts
// Edge/Chrome in headless mode and speaks the DevTools protocol over Bun's
// built-in WebSocket.
//
//   bun .claude/skills/run-darktide/driver.ts < script.txt
//   bun .claude/skills/run-darktide/driver.ts <<'EOF'
//   nav /calculator
//   wait-for text=Breakpoints
//   screenshot calculator
//   EOF
//
// One command per line (see HELP). Lines starting with # are comments. Any
// failing command prints "ERR ..." and makes the process exit 1 at the end.

import { mkdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const HELP = `commands:
  nav <path|url>             go to BASE+path (BASE defaults to http://localhost:5173) and wait for load
  wait-for text=<t>          wait (15s) until the page's text contains <t>
  wait-for <css>             wait (15s) until a selector matches
  click <css>                click the first match (el.click())
  click-text <t>             click the innermost button/a/label/[role]/option whose text is <t>
  fill <css> <value>         set an input's value and fire input+change (works with Svelte bind:value)
  select <css> <value>       set a <select>'s value and fire change
  eval <js>                  run JS in the page, print the result as JSON (await is allowed)
  text [css]                 print innerText of the selector (default body), cut at 4000 chars
  screenshot [name] [css]    save a PNG to SHOTS/<name>.png; with css, crop to that element (full page otherwise)
  viewport <w> <h>           resize the viewport (default 1400x900)
  sleep <ms>                 wait
  console                    print console errors and uncaught exceptions seen so far
  url                        print the current URL
  help                       this text`;

const BASE = process.env.BASE ?? 'http://localhost:5173';
const SHOTS = resolve(process.env.SHOTS ?? join(tmpdir(), 'darktide-shots'));
const PORT = Number(process.env.CDP_PORT ?? 9333);

function findBrowser(): string {
	const candidates = [
		process.env.BROWSER,
		'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
		'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
		'C:/Program Files/Google/Chrome/Application/chrome.exe',
		'/usr/bin/chromium',
		'/usr/bin/chromium-browser',
		'/usr/bin/google-chrome',
		'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
	];
	const found = candidates.find((c) => c && existsSync(c));
	if (!found) throw new Error('no Chromium-based browser found; set BROWSER=/path/to/chrome');
	return found;
}

const profile = mkdtempSync(join(tmpdir(), 'darktide-cdp-'));
const browser = Bun.spawn(
	[
		findBrowser(),
		'--headless=new',
		`--remote-debugging-port=${PORT}`,
		`--user-data-dir=${profile}`,
		'--no-first-run',
		'--no-default-browser-check',
		'--disable-gpu',
		'--window-size=1400,900',
		'about:blank'
	],
	{ stdout: 'ignore', stderr: 'ignore' }
);

async function pageSocketUrl(): Promise<string> {
	const deadline = Date.now() + 15000;
	while (Date.now() < deadline) {
		try {
			const targets = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()) as {
				type: string;
				webSocketDebuggerUrl: string;
			}[];
			const page = targets.find((t) => t.type === 'page');
			if (page) return page.webSocketDebuggerUrl;
		} catch {}
		await Bun.sleep(200);
	}
	throw new Error(`browser did not open DevTools on port ${PORT}`);
}

const ws = new WebSocket(await pageSocketUrl());
await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));

let nextId = 1;
const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
const listeners: ((method: string, params: any) => void)[] = [];
const errors: string[] = [];

ws.onmessage = (ev) => {
	const msg = JSON.parse(String(ev.data));
	if (msg.id && pending.has(msg.id)) {
		const p = pending.get(msg.id)!;
		pending.delete(msg.id);
		msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
	} else if (msg.method) {
		for (const l of listeners) l(msg.method, msg.params);
	}
};

function send(method: string, params: object = {}): Promise<any> {
	const id = nextId++;
	ws.send(JSON.stringify({ id, method, params }));
	return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

listeners.push((method, params) => {
	if (method === 'Runtime.exceptionThrown') {
		const d = params.exceptionDetails;
		errors.push(`exception: ${d.exception?.description ?? d.text}`);
	} else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
		errors.push(`console.error: ${params.args.map((a: any) => a.value ?? a.description ?? '').join(' ')}`);
	} else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
		errors.push(`log: ${params.entry.text} ${params.entry.url ?? ''}`);
	}
});

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });

async function evaluate(expression: string): Promise<any> {
	const r = await send('Runtime.evaluate', {
		expression: `(async () => { ${expression.includes('return') ? expression : `return (${expression})`} })()`,
		awaitPromise: true,
		returnByValue: true
	});
	if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
	return r.result.value;
}

async function waitUntil(expression: string, what: string, ms = 15000) {
	const deadline = Date.now() + ms;
	while (Date.now() < deadline) {
		try {
			if (await evaluate(expression)) return;
		} catch {}
		await Bun.sleep(150);
	}
	throw new Error(`timed out waiting for ${what}`);
}

const q = (s: string) => JSON.stringify(s);
let viewport = { w: 1400, h: 900 };

async function run(line: string): Promise<string | undefined> {
	const [cmd, ...rest] = line.split(' ');
	const arg = rest.join(' ');
	switch (cmd) {
		case 'help':
			return HELP;
		case 'nav': {
			const url = /^https?:/.test(arg) ? arg : BASE + arg;
			const loaded = new Promise<void>((r) => listeners.push((m) => m === 'Page.loadEventFired' && r()));
			await send('Page.navigate', { url });
			await Promise.race([loaded, Bun.sleep(30000)]);
			return url;
		}
		case 'wait-for':
			if (arg.startsWith('text=')) {
				const t = arg.slice(5);
				await waitUntil(`document.body && document.body.innerText.includes(${q(t)})`, `text ${q(t)}`);
			} else {
				await waitUntil(`!!document.querySelector(${q(arg)})`, `selector ${arg}`);
			}
			return 'ok';
		case 'click':
			await evaluate(`{ const el = document.querySelector(${q(arg)}); if (!el) throw new Error('no match: ' + ${q(arg)}); el.scrollIntoView({block:'center'}); el.click(); return true }`);
			return 'ok';
		case 'click-text':
			return evaluate(`{
				const want = ${q(arg)};
				const els = [...document.querySelectorAll('button, a, label, option, summary, [role]')]
					.filter((e) => e.innerText?.trim() === want || e.textContent?.trim() === want);
				const el = els.find((e) => !els.some((o) => o !== e && e.contains(o))) ?? els[0];
				if (!el) throw new Error('no element with text ' + want);
				el.scrollIntoView({block:'center'}); el.click();
				return el.tagName.toLowerCase();
			}`);
		case 'fill':
		case 'select': {
			const [sel, ...v] = rest;
			const value = v.join(' ');
			await evaluate(`{
				const el = document.querySelector(${q(sel)});
				if (!el) throw new Error('no match: ' + ${q(sel)});
				const proto = Object.getPrototypeOf(el);
				Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${q(value)});
				el.dispatchEvent(new Event('input', { bubbles: true }));
				el.dispatchEvent(new Event('change', { bubbles: true }));
				return true
			}`);
			return 'ok';
		}
		case 'eval':
			return JSON.stringify(await evaluate(arg));
		case 'text': {
			const t: string = await evaluate(`document.querySelector(${q(arg || 'body')})?.innerText ?? null`);
			if (t == null) throw new Error(`no match: ${arg}`);
			return t.length > 4000 ? t.slice(0, 4000) + '\n...[cut]' : t;
		}
		case 'screenshot': {
			const [name = `shot-${Date.now()}`, ...selParts] = rest;
			const sel = selParts.join(' ');
			let clip: object | undefined;
			if (sel) {
				const r = await evaluate(`{ const el = document.querySelector(${q(sel)}); if (!el) throw new Error('no match: ' + ${q(sel)}); el.scrollIntoView({block:'start'}); const b = el.getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height, scale: 1 } }`);
				clip = r;
			}
			let shot;
			if (clip) {
				shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip });
			} else {
				// captureBeyondViewport paints sticky elements (header, sidebar) at the
				// current scroll offset, mid-page. Instead grow the viewport to the
				// whole document, scrolled to the top, then put it back.
				// Inner scrollers sized in vh (the breakpoint table) grow with the
				// viewport, so re-measure until the height settles.
				let height = 0;
				for (let i = 0; i < 5; i++) {
					const h: number = await evaluate('(scrollTo(0, 0), Math.ceil(document.documentElement.scrollHeight))');
					if (h === height) break;
					height = h;
					await send('Emulation.setDeviceMetricsOverride', { width: viewport.w, height, deviceScaleFactor: 1, mobile: false });
					await Bun.sleep(300);
				}
				shot = await send('Page.captureScreenshot', { format: 'png' });
				await send('Emulation.setDeviceMetricsOverride', { width: viewport.w, height: viewport.h, deviceScaleFactor: 1, mobile: false });
			}
			mkdirSync(SHOTS, { recursive: true });
			const file = join(SHOTS, `${name}.png`);
			await Bun.write(file, Buffer.from(shot.data, 'base64'));
			return file;
		}
		case 'viewport': {
			const [w, h] = rest.map(Number);
			viewport = { w, h };
			await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
			return 'ok';
		}
		case 'sleep':
			await Bun.sleep(Number(arg));
			return 'ok';
		case 'console':
			return errors.length ? errors.join('\n') : '(no errors)';
		case 'url':
			return evaluate('location.href');
		default:
			throw new Error(`unknown command ${cmd}; try help`);
	}
}

let failed = false;
const decoder = new TextDecoder();
let buffered = '';
const lines: string[] = [];
for await (const chunk of Bun.stdin.stream()) buffered += decoder.decode(chunk);
lines.push(...buffered.split(/\r?\n/));

for (const raw of lines) {
	const line = raw.trim();
	if (!line || line.startsWith('#')) continue;
	console.log(`> ${line}`);
	try {
		const out = await run(line);
		if (out !== undefined) console.log(out);
	} catch (e) {
		failed = true;
		console.log(`ERR ${(e as Error).message}`);
	}
}

ws.close();
browser.kill();
await browser.exited;
try {
	rmSync(profile, { recursive: true, force: true });
} catch {}
process.exit(failed ? 1 : 0);
