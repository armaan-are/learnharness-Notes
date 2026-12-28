import { markdown, type Entry, type Library, type Sheet } from "@/src/core";
export async function request<T>(action?: object): Promise<T> {
	const res = await fetch(
		"/api/notebook",
		action
			? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action) }
			: { cache: "no-store" },
	);
	const body = await res.json();
	if (!res.ok) throw Error(body.error ?? "Notebook unavailable.");
	return body;
}
export class Notebook {
	data: Library = { notes: [], folders: [], legacy: [], sessions: {} };
	ready = false;
	generation = 0;
	error = "";
	dirty = new Set<string>();
	pending = new Map<string, Promise<void>>();
	timers = new Map<string, number>();
	cursors = new Map<string, { side: number; from: number; to: number }>();
	resets = new Map<string, number>();
	listeners = new Set<() => void>();
	subscribe = (fn: () => void) => {
		this.listeners.add(fn);
		return () => {
			this.listeners.delete(fn);
		};
	};
	tick = () => this.generation;
	private reported = false;
	notify = () => {
		const dirty = this.dirty.size > 0;
		if (this.reported !== dirty) {
			window.lh?.setNotesDirty?.(dirty);
			this.reported = dirty;
		}
		this.generation++;
		this.listeners.forEach((fn) => fn());
	};
	fail = (e: unknown) => {
		this.error = e instanceof Error ? e.message : String(e);
		this.notify();
	};
	find = (id: string) => this.data.notes.find((n) => n.id === id);
	private readVersion = 0;
	private recoveryKey = (id: string) => "lh:note-draft:" + id;
	async refresh() {
		const version = ++this.readVersion;
		try {
			const next = await request<Library>();
			if (version !== this.readVersion) return;
			for (const n of next.notes) {
				const local = this.find(n.id);
				if (local && this.dirty.has(n.id)) {
					Object.assign(n, {
						title: local.title,
						columns: local.columns,
						color: local.color,
						revision: local.revision,
					});
				} else if (!local) {
					const saved = sessionStorage.getItem(this.recoveryKey(n.id));
					if (saved) {
						const draft: Entry = JSON.parse(saved);
						Object.assign(n, {
							title: draft.title,
							columns: draft.columns,
							color: draft.color,
							revision: draft.revision,
						});
						this.dirty.add(n.id);
						this.error = "Recovered an unsaved draft. Review before retrying.";
					}
				} else if (local.revision > n.revision) {
					Object.assign(n, {
						title: local.title,
						columns: local.columns,
						color: local.color,
						revision: local.revision,
					});
				} else if (local.revision !== n.revision) this.reset(n.id);
				else n.columns = local.columns;
			}
			for (const n of this.data.notes)
				if (this.dirty.has(n.id) && !next.notes.some((item) => item.id === n.id)) {
					next.notes.push(n);
					this.error = "Note removed elsewhere. Copy your draft before reloading.";
				}
			this.data = next;
			this.ready = true;
			this.notify();
		} catch (e) {
			this.fail(e);
		}
	}
	reset(id: string) {
		this.resets.set(id, (this.resets.get(id) ?? 0) + 1);
	}
	async action(a: object) {
		try {
			const result = await request<{ id: string }>(a);
			await this.refresh();
			if (a && "action" in a && a.action === "create" && !this.find(result.id)) await this.refresh();
			return result.id;
		} catch (e) {
			this.fail(e);
		}
	}
	cache(n: Entry) {
		try {
			sessionStorage.setItem(this.recoveryKey(n.id), JSON.stringify(n));
		} catch {
			this.error = "Local recovery storage full. Keep this window open until saved.";
		}
	}
	edit(id: string, fields: Partial<Pick<Sheet, "columns" | "color" | "title">>) {
		const n = this.find(id);
		if (!n) return;
		Object.assign(n, fields);
		this.dirty.add(id);
		this.cache(n);
		if (!this.timers.has(id))
			this.timers.set(
				id,
				window.setTimeout(() => void this.save(id), 520),
			);
		this.notify();
	}
	async save(id: string): Promise<void> {
		window.clearTimeout(this.timers.get(id));
		this.timers.delete(id);
		const running = this.pending.get(id);
		if (running) {
			await running;
			if (this.error) return;
			return this.save(id);
		}
		const n = this.find(id);
		if (!n || !this.dirty.has(id)) return;
		const note = { ...n };
		const job = request<Sheet>({ action: "save", note })
			.then((saved) => {
				const current = this.find(id)!;
				current.revision = saved.revision;
				if (
					JSON.stringify([current.columns, current.title, current.color]) ===
					JSON.stringify([note.columns, note.title, note.color])
				) {
					this.dirty.delete(id);
					sessionStorage.removeItem(this.recoveryKey(id));
				} else this.cache(current);
			})
			.catch(this.fail)
			.finally(() => {
				this.pending.delete(id);
				this.notify();
			});
		this.pending.set(id, job);
		await job;
	}
	flush = () => Promise.all([...this.dirty].map((id) => this.save(id)));
	async reload(id: string) {
		if (!window.confirm("Discard the local draft and load the saved note?")) return;
		await this.pending.get(id);
		this.dirty.delete(id);
		sessionStorage.removeItem(this.recoveryKey(id));
		this.error = "";
		this.reset(id);
		await this.refresh();
	}
	async settle() {
		await this.sequence;
		await this.flush();
		return this.dirty.size === 0;
	}
	private sequence = Promise.resolve();
	session(session: string, append?: string, open?: (id: string) => void) {
		this.sequence = this.sequence
			.then(async () => {
				if (!this.ready) await this.refresh();
				let id = this.data.notes.find((n) => n.session === session)?.id;
				if (!id) id = await this.action({ action: "create", session });
				if (!id) return;
				const n = this.find(id);
				if (!n) return;
				if (append) {
					const doc = n.columns[0];
					this.reset(id);
					this.edit(id, {
						columns: [
							{ type: "doc", content: [...(doc.content ?? []), markdown(append), { type: "paragraph" }] },
							n.columns[1],
						],
					});
					await this.save(id);
				}
				open?.(id);
			})
			.catch(this.fail);
	}
}
