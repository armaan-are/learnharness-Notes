import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { PATHS } from "../../config.ts";
import { emit } from "../core/events.ts";
import { blank, compareNotes, markdown, validateDoc, type Entry, type Sheet, type Library } from "../core/notebook.ts";
import { writeFileAtomicSync } from "../store/atomic-write.ts";
import { sourceDirectory } from "./source-organization.ts";
import { stores } from "./stores.ts";
import { requireFolderScopesUnchanged } from "./folder-deletion-scope.ts";

const root = path.join(/* turbopackIgnore: true */ PATHS.data, "notebook");
const old = path.join(/* turbopackIgnore: true */ PATHS.data, "core-plugin-data", "session-notes");
const valid = (id: string) => typeof id === "string" && /^[a-z0-9_-]{1,250}$/i.test(id);
function file(id: string) {
	if (!valid(id)) throw Error("Invalid document ID.");
	return path.join(/* turbopackIgnore: true */ root, id + ".json");
}
function read(target: string) {
	if (!fs.lstatSync(target).isFile()) throw Error("Invalid document file.");
	return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(target));
}
function check(n: Sheet) {
	if (
		!valid(n.id) ||
		!Number.isSafeInteger(n.revision) ||
		!Number.isInteger(n.color) ||
		n.color < 0 ||
		n.color > 12 ||
		typeof n.title !== "string" ||
		!n.title.trim() ||
		!Array.isArray(n.columns) ||
		n.columns.length !== 2
	)
		throw Error("Invalid note.");
	n.columns.forEach((c) => validateDoc(c));
	return n;
}
function load(id: string) {
	const n = check(JSON.parse(read(file(id))));
	if (n.id !== id) throw Error("Note ID mismatch.");
	return n;
}
const legacyIds = () =>
	fs.existsSync(old)
		? fs
				.readdirSync(old)
				.filter((f) => f.endsWith(".md") && valid(f.slice(0, -3)))
				.map((f) => f.slice(0, -3))
		: [];
export function library(): Library {
	const organization = stores.sourceOrganizationStore.read();
	const sessions = Object.fromEntries(
		stores.chatStore.listChats().map((c) => [c.id, organization.placements[c.id]?.folderId ?? null]),
	);
	const notes: Entry[] = [];
	const legacy = new Set(legacyIds());
	for (const [key, p] of Object.entries(organization.placements)) {
		if (!key.startsWith("fn:")) continue;
		const n = load(key.slice(3));
		if (n.importedFrom || n.session) legacy.delete((n.importedFrom ?? n.session)!);
		if (n.session && !Object.hasOwn(sessions, n.session)) delete n.session;
		notes.push({ ...n, parent: p.folderId, position: p.position, follow: !!p.follow && !!n.session });
	}
	return { notes, folders: organization.folders, sessions, legacy: [...legacy] };
}
export class Conflict extends Error {}
type Action = {
	action: string;
	id: string;
	parent: string | null;
	before?: string;
	note: Sheet;
	session?: string;
	icon: number;
	tint: number;
	items?: Array<{
		id: string;
		kind: string;
		parent?: string;
		title: string;
		icon: number;
		tint: number;
		position?: number;
		columns: Sheet["columns"];
		color: number;
	}>;
};
export function changeNotebook(a: Action) {
	if (a.action === "save") {
		const n = a.note;
		if (!stores.sourceOrganizationStore.read().placements["fn:" + n.id])
			throw new Conflict("Note removed. Copy your draft before reloading.");
		const prev = load(n.id);
		const next = check({ ...prev, title: n.title, columns: n.columns, color: n.color, revision: prev.revision + 1 });
		if (prev.revision !== n.revision) {
			if (JSON.stringify({ ...next, revision: prev.revision }) === JSON.stringify(prev)) return prev;
			throw new Conflict("This note changed in another window. Your draft is still here.");
		}
		writeFileAtomicSync(file(n.id), JSON.stringify(next), { mode: 0o600 });
		emit("notebook-changed", {});
		return next;
	}
	const lib = library();
	const directory = sourceDirectory.read();
	const state = directory.organization;
	const staged: Sheet[] = [];
	const snapshot = structuredClone(state);
	const exists = (p: string | null) => p === null || state.folders.some((f) => f.id === p);
	const add = (n: Sheet, parent: string | null, position?: number) => {
		if (!exists(parent)) throw Error("Destination no longer exists.");
		if (state.placements["fn:" + n.id]) return;
		staged.push(check(n));
		state.placements["fn:" + n.id] = { folderId: parent, follow: n.session, position };
	};
	let id = a.id;
	const current = lib.notes.find((n) => n.id === id);
	const key = "fn:" + id;
	const style = (icon: number, tint: number) => ({
		icon: Number.isInteger(icon) && icon >= 0 && icon < 40 ? icon : 8,
		tint: Number.isInteger(tint) && tint >= 0 && tint < 8 ? tint : 5,
	});
	if (a.action === "style") {
		const folder = state.folders.find((f) => f.id === id);
		if (!folder) throw Error("Missing group.");
		Object.assign(folder, style(a.icon, a.tint));
	} else if (a.action === "import") {
		if (!Array.isArray(a.items)) throw Error("Missing library.");
		const items = a.items;
		if (new Set(items.map((i) => i.id)).size !== items.length) throw Error("Duplicate IDs in bundle.");
		const mapped = (v: string) => {
			if (!valid(v)) throw Error("Invalid import ID.");
			return "swift_" + v;
		};
		for (const x of items) {
			if (!["group", "folder", "note"].includes(x.kind)) throw Error("Invalid library entry.");
			if (x.kind !== "note" && !exists(mapped(x.id)))
				state.folders.push({
					id: mapped(x.id),
					parentId: x.parent ? mapped(x.parent) : null,
					name: x.title,
					createdAt: new Date().toISOString(),
					...style(x.icon, x.tint),
				});
		}
		for (const x of items)
			if (x.kind === "note")
				add(
					{ id: mapped(x.id), title: x.title, revision: 1, columns: x.columns, color: x.color },
					x.parent ? mapped(x.parent) : null,
					x.position,
				);
	} else if (a.action === "create" || a.action === "legacy") {
		const chats = stores.chatStore.listChats();
		const candidates = a.action === "legacy" ? lib.legacy : [a.session];
		for (const session of candidates) {
			if (session !== undefined && !valid(session)) throw Error("Invalid session.");
			const chat = session ? chats.find((c) => c.id === session) : undefined;
			if (session && !chat && a.action !== "legacy") throw Error("Session no longer exists.");
			const existing = session && lib.notes.find((n) => n.session === session);
			if (existing) {
				id = existing.id;
				continue;
			}
			id = session ? "md_" + session : randomUUID();
			if (fs.existsSync(file(id)) && !state.placements["fn:" + id]) id = randomUUID();
			const source =
				session && lib.legacy.includes(session)
					? read(path.join(/* turbopackIgnore: true */ old, session + ".md"))
					: "";
			add(
				{
					id,
					title: chat?.title || session || "Untitled Note",
					session: chat?.id,
					importedFrom: session,
					revision: 1,
					color: 0,
					columns: [source ? { type: "doc", content: [markdown(source), { type: "paragraph" }] } : blank(), blank()],
				},
				session ? (lib.sessions[session] ?? null) : a.parent,
			);
		}
	} else if (current && a.action === "trash") {
		if (current.revision !== a.note.revision) throw new Conflict("Reload the changed note before deleting.");
		delete state.placements[key];
	} else if (current && (a.action === "move" || a.action === "follow")) {
		const follow = a.action === "follow" ? current.session : undefined;
		const parent = follow ? (lib.sessions[follow] ?? null) : a.parent;
		if (!exists(parent)) throw Error("Destination no longer exists.");
		const siblings = lib.notes.filter((n) => n.id !== id && n.parent === parent).sort(compareNotes);
		const index = siblings.findIndex((n) => n.id === a.before);
		siblings.splice(index < 0 ? siblings.length : index, 0, current);
		state.placements[key] = { folderId: parent, follow };
		siblings.forEach((n, i) => {
			state.placements["fn:" + n.id]!.position = i;
		});
	} else throw Error("Unknown note or action.");
	requireFolderScopesUnchanged(directory);
	fs.mkdirSync(root, { recursive: true, mode: 0o700 });
	const trash = path.join(/* turbopackIgnore: true */ root, "Trash", randomUUID() + ".json");
	const written: string[] = [];
	const importing =
		a.action === "legacy" ||
		a.action === "import" ||
		staged.some((n) => n.importedFrom && lib.legacy.includes(n.importedFrom));
	const batch = path.join(/* turbopackIgnore: true */ root, "imports", randomUUID());
	if (importing) {
		fs.mkdirSync(batch, { recursive: true, mode: 0o700 });
		writeFileAtomicSync(path.join(/* turbopackIgnore: true */ batch, "organization-before.json"), JSON.stringify(snapshot), { mode: 0o600 });
		writeFileAtomicSync(
			path.join(/* turbopackIgnore: true */ batch, "manifest.json"),
			JSON.stringify({
				folders: state.folders.filter((f) => !snapshot.folders.some((old) => old.id === f.id)).map((f) => f.id),
				documents: staged.map((n) => ({
					id: n.id,
					source: n.importedFrom,
					sha256: createHash("sha256").update(JSON.stringify(n)).digest("hex"),
				})),
			}),
			{ mode: 0o600 },
		);
	}
	let moved = false;
	try {
		for (const n of staged) {
			if (fs.existsSync(file(n.id))) {
				if (importing && JSON.stringify(load(n.id)) === JSON.stringify(n)) continue;
				throw Error("Existing file needs review before import.");
			}
			const payload = JSON.stringify(n);
			writeFileAtomicSync(file(n.id), payload, { mode: 0o600 });
			written.push(n.id);
			if (importing && JSON.stringify(load(n.id)) !== payload) throw Error("Failed to verify converted data.");
		}
		if (a.action === "trash") {
			fs.mkdirSync(path.dirname(trash), { recursive: true });
			fs.renameSync(file(id), trash);
			moved = true;
		}
		stores.sourceOrganizationStore.write(state);
	} catch (error) {
		if (moved) fs.renameSync(trash, file(id));
		for (const saved of written) fs.unlinkSync(file(saved));
		throw error;
	}
	emit("notebook-changed", {});
	return { id };
}
