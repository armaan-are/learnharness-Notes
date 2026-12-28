import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, it } from "node:test";
import { folderDeletionScope, textOf, blank } from "../src/core/index.ts";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "lh-notebook-"));
process.env.LH_DATA_DIR = root;
process.env.LH_AUTH_FILE = path.join(root, "auth.json");
const { GET, POST } = await import("../app/api/notebook/route.ts");
const { sourceDirectory, stores, deleteFolderWithSessions } = await import("../src/server/index.ts");
const { library } = await import("../src/server/notebook.ts");
after(() => fs.rmSync(root, { recursive: true, force: true }));
async function post(action: object, status = 200) {
	const response = await POST(
		new Request("http://localhost/api/notebook", {
			method: "POST",
			body: JSON.stringify(action),
			headers: { "Content-Type": "application/json" },
		}),
	);
	const body = await response.json();
	assert.equal(response.status, status, JSON.stringify(body));
	return body;
}
const folder = (name: string, parentId: string | null = null) =>
	sourceDirectory.change({ action: "create-folder", name, parentId }).createdFolderId!;
const find = (id: string) => library().notes.find((n) => n.id === id)!;

it("shares the same default session document, inherits placement until moved, detaches on deletion", async () => {
	const session = stores.chatStore.createChat("Biology").id;
	const outer = folder("Biology"),
		inner = folder("Cells", outer);
	const move = (parentId: string) => sourceDirectory.change({ action: "move", kind: "source", id: session, parentId });
	move(inner);
	const { id } = await post({ action: "create", session });
	assert.equal((await post({ action: "create", session })).id, id);
	assert.equal(find(id).parent, inner);
	move(outer);
	assert.equal(find(id).parent, outer);
	await post({ action: "move", id, parent: null });
	move(inner);
	assert.equal(find(id).parent, null);
	await post({ action: "follow", id });
	assert.equal(find(id).parent, inner);
	const scope = folderDeletionScope(sourceDirectory.read(), inner)!;
	assert.ok(scope.noteIds.includes("fn:" + id));
	await deleteFolderWithSessions(inner, "preserve", scope);
	assert.equal(find(id).parent, outer);
	assert.equal(find(id).session, undefined);
	assert.throws(() => sourceDirectory.change({ action: "delete-folder", id: outer }), /empty/);
	assert.equal(stores.graphStore.readSources().length, 0);
});
it("saves both columns atomically, detects concurrent edits, supports retries and Trash", async () => {
	const { id } = await post({ action: "create", parent: null });
	const original = find(id);
	const note = {
		...original,
		color: 4,
		columns: ["Left", "Right"].map((text) => ({
			type: "doc",
			content: [{ type: "paragraph", content: [{ type: "text", text }] }],
		})),
	};
	const result = await post({ action: "save", note });
	assert.equal((await post({ action: "save", note })).revision, result.revision);
	await post({ action: "save", note: { ...original, title: "Conflicting" } }, 409);
	assert.deepEqual(find(id).columns.map(textOf), ["Left", "Right"]);
	assert.equal(find(id).color, 4);
	await post({ action: "trash", id, note: original }, 409);
	await post({ action: "trash", id, note: result });
	assert.equal(find(id), undefined);
	assert.ok(fs.readdirSync(path.join(root, "notebook", "Trash")).length);
	await post({ action: "save", note }, 409);
});
it("imports orphan Markdown exactly once, preserving the original", async () => {
	const old = path.join(root, "core-plugin-data", "session-notes");
	fs.mkdirSync(old, { recursive: true });
	const source = "# Chapter\r\n\r\n**bold** $x^2$\r\n";
	fs.writeFileSync(path.join(old, "old.md"), source);
	await post({ action: "legacy" });
	await post({ action: "legacy" });
	assert.equal(library().legacy.length, 0);
	assert.equal(textOf(find("md_old").columns[0].content![0]!), source);
	assert.equal(fs.readFileSync(path.join(old, "old.md"), "utf8"), source);
});
it("validates imports before publishing and reuses stable IDs", async () => {
	const items = [
		{ id: "g", kind: "group", title: "Books", icon: 4, tint: 3 },
		{ id: "n", kind: "note", title: "Notes", parent: "g", columns: [blank(), blank()], color: 2 },
	];
	await post({ action: "import", items: [...items, { ...items[1], id: "bad", color: 88 }] }, 400);
	assert.equal(find("swift_n"), undefined);
	await post({ action: "import", items });
	await post({ action: "import", items });
	assert.equal(find("swift_n").parent, "swift_g");
	assert.equal(library().folders.filter((f) => f.id === "swift_g").length, 1);
	assert.equal(library().folders.find((f) => f.id === "swift_g")?.icon, 4);
	await post({ action: "import", items: [{ ...items[1], id: "../invalid" }] }, 400);
	const doc = path.join(root, "notebook", "swift_n.json");
	fs.writeFileSync(doc, "broken");
	assert.equal(GET().status, 500);
	await post({ action: "save", note: { id: "swift_n" } }, 400);
	assert.equal(fs.readFileSync(doc, "utf8"), "broken");
});
