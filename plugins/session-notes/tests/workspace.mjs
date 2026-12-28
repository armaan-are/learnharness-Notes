// End-to-end smoke for the shared notebook. Run after npm run build.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import puppeteer from "puppeteer-core";
import { stopOwnedSmokeServer } from "../../../scripts/lib/owned-smoke-lifetime.mjs";
const root = path.resolve(import.meta.dirname, "../../..");
const home = fs.mkdtempSync(path.join(os.tmpdir(), "lh-workspace-"));
const data = path.join(home, "data");
const id = "chat_science";
let server,
	browser,
	log = "";
try {
	const legacy = path.join(data, "core-plugin-data", "session-notes");
	fs.mkdirSync(legacy, { recursive: true });
	fs.mkdirSync(path.join(data, "chats"));
	const at = new Date().toISOString();
	const usage = {
		input: 0,
		output: 0,
		totalTokens: 0,
		cacheRead: 0,
		cacheWrite: 0,
		cost: { input: 0, output: 0, total: 0, cacheRead: 0, cacheWrite: 0 },
	};
	const passage = "A cell is the smallest unit of life.";
	fs.writeFileSync(
		path.join(data, "chats", id + ".json"),
		JSON.stringify({
			id,
			kind: "teach",
			title: "Biology",
			version: 1,
			createdAt: at,
			updatedAt: at,
			tree: { nodes: [], edges: [], version: 1 },
			messages: [
				{ id: "u", role: "user", content: "Synthetic session", timestamp: 1 },
				{
					id: "a",
					role: "assistant",
					api: "openai-completions",
					model: "synthetic",
					provider: "custom",
					usage,
					stopReason: "stop",
					timestamp: 2,
					content: [{ type: "text", text: passage }],
				},
			],
		}),
	);
	const source = "# Sample\n\n**Cell** $x^2$\n\n| A | B |\n|---|---|\n|1|2|";
	fs.writeFileSync(path.join(legacy, id + ".md"), source);
	const listener = net.createServer().listen(0, "127.0.0.1");
	await once(listener, "listening");
	const port = listener.address().port;
	listener.close();
	await once(listener, "close");
	const origin = "http://127.0.0.1:" + port;
	server = spawn(
		process.execPath,
		["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
		{
			cwd: root,
			detached: true,
			env: {
				PATH: process.env.PATH,
				HOME: home,
				TMPDIR: home,
				LH_DATA_DIR: data,
				LH_AUTH_FILE: path.join(home, "auth.json"),
				LH_IGNORE_ENV_KEYS: "1",
				NEXT_TELEMETRY_DISABLED: "1",
				NODE_ENV: "production",
			},
			stdio: ["ignore", "pipe", "pipe"],
		},
	);
	for (const stream of [server.stdout, server.stderr]) stream.on("data", (b) => (log += b));
	for (let n = 0; !log.includes("Ready in"); n++) {
		if (n > 400 || server.exitCode !== null) throw Error("Server did not start");
		await wait(100);
	}
	browser = await puppeteer.launch({
		executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
		headless: true,
		userDataDir: path.join(home, "profile"),
	});
	const p = await browser.newPage();
	await p.setViewport({ width: 1320, height: 850 });
	const errors = [],
		forbidden = [];
	let fault = false;
	p.on("pageerror", (e) => errors.push(e.message));
	await p.setRequestInterception(true);
	p.on("request", (r) => {
		const url = new URL(r.url());
		if (url.protocol.startsWith("http") && url.origin !== origin) return r.abort();
		if (r.method() === "POST" && /^\/api\/(chat|stt)(\/|$)/.test(url.pathname)) {
			forbidden.push(url.pathname);
			return r.abort();
		}
		if (fault && r.method() === "POST" && url.pathname === "/api/notebook")
			return r.respond({ status: 500, contentType: "application/json", body: '{"error":"Disk full"}' });
		return r.continue();
	});
	const visible = (s) => p.waitForSelector(s, { visible: true, timeout: 18000 });
	const click = async (s) => {
		await visible(s);
		await p.click(s);
	};
	const learn = '[aria-label="Workspace"] button:first-of-type',
		notes = '[aria-label="Workspace"] button:last-of-type';
	const left = '[aria-label="Left column"]',
		right = '[aria-label="Right column"]';
	const load = () => p.evaluate(async () => await (await fetch("/api/notebook")).json());
	await p.goto(origin + "/chat/" + id);
	await visible(notes);
	assert.equal(await p.$('[aria-label="Open Notes"]'), null);
	assert.equal(
		await p.evaluate(
			async () =>
				(
					await fetch("/api/plugins/session-notes", {
						method: "PUT",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({ enabled: true }),
					})
				).ok,
		),
		true,
	);
	await p.reload();
	await visible("[data-source-message-id] p");
	await p.evaluate((passage) => {
		const text = [...document.querySelectorAll("[data-source-message-id] p")].find((el) => el.textContent === passage);
		const range = document.createRange();
		range.selectNodeContents(text);
		const selection = getSelection();
		selection.removeAllRanges();
		selection.addRange(range);
		text.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
	}, passage);
	await click('[data-testid="selection-toolbar"] button[aria-label="Add to Notes (session)"]');
	await p.waitForFunction(
		async (passage) => JSON.stringify(await (await fetch("/api/notebook")).json()).includes(passage),
		{},
		passage,
	);
	assert.equal(await p.$(".fn-panel"), null, "adding the tutor passage does not open the panel");
	await click('[aria-label="Open Notes"]');
	await visible(".fn-panel .katex");
	await visible(".fn-panel table");
	await click('[title="Edit Markdown"]');
	await visible('[aria-label="Markdown source"]');
	assert.equal(await p.$eval("textarea[aria-label='Markdown source']", (el) => el.value), source);
	await click(notes);
	await click(right);
	await p.keyboard.type("/h Cells");
	await p.keyboard.press("Enter");
	await p.keyboard.type("Mitochondria");
	await click(learn);
	await p.waitForFunction((s) => document.querySelector(s)?.innerText.includes("Mitochondria"), {}, right);
	await click(notes);
	await visible(".fn-page h2");
	await click("button::-p-text(PDF)");
	await visible("dialog img");
	await click("dialog button::-p-text(Cancel)");
	await click('[title="New note"]');
	await p.waitForFunction(() => document.querySelector('[title="Rename note"]')?.innerText === "Untitled Note");
	await click(left);
	await p.keyboard.type("/t first");
	await p.keyboard.press("Tab");
	await p.keyboard.type("second");
	assert.equal(await p.$eval(".fn-page td:nth-child(2)", (e) => e.innerText.trim()), "second");
	await p.keyboard.press("Enter");
	await p.keyboard.type("/c a");
	await p.keyboard.press("Tab");
	await p.keyboard.type("b");
	assert.equal(await p.$eval(".fn-page pre", (e) => e.innerText.trim()), "a    b");
	await p.keyboard.press("Escape");
	fault = true;
	await p.keyboard.type("unique content");
	await click(learn);
	await visible('[role="alert"]');
	fault = false;
	await click('[role="alert"] button::-p-text(Retry)');
	await p.waitForFunction(async () =>
		JSON.stringify(await (await fetch("/api/notebook")).json()).includes("unique content"),
	);
	await click(notes);
	await click("#note-search");
	await p.keyboard.type("unique content");
	await visible(".fn-tree .fn-row");
	assert.equal((await load()).notes.length, 2);
	assert.equal(fs.readFileSync(path.join(legacy, id + ".md"), "utf8"), source);
	assert.deepEqual(forbidden, []);
	assert.deepEqual(errors, []);
	console.log("Shared workspace browser checks passed");
} catch (e) {
	console.error(log.slice(-1200));
	throw e;
} finally {
	await browser?.close();
	if (server?.pid) await stopOwnedSmokeServer(server);
	fs.rmSync(home, { recursive: true, force: true });
}
