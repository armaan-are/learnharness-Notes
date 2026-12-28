"use client";
import React, { createContext, useContext, useEffect, useState, useSyncExternalStore, useRef } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useServerEvent, useServerResync } from "../server-events";
import { useSourceDirectory } from "../source-directory";
import { actionForBinding, eventBinding } from "@/src/core";
import { Notebook } from "./store";
import { LibraryView, LibraryDialog, Tree } from "./library";
import dynamic from "next/dynamic";
const Writer = dynamic(() => import("./writer"), {
	ssr: false,
	loading: () => <div className="p-4 text-sm text-muted-foreground">Opening note…</div>,
});
type Panel = { container: HTMLElement; session: string; id: string };
type Dialog = { kind: string; id?: string; parent?: string | null; x?: number; y?: number };
function useWorkspace() {
	const [book] = useState(() => new Notebook());
	useSyncExternalStore(book.subscribe, book.tick, book.tick);
	const [active, setActive] = useState(false);
	const learnPath = useRef("");
	const [selected, select] = useState("");
	const [open, setOpen] = useState<string[]>([]);
	const [expanded, expand] = useState<string[]>([]);
	const [query, search] = useState("");
	const [panel, setPanel] = useState<Panel>();
	const [dialog, show] = useState<Dialog>();
	const [pdf, setPdf] = useState(false);
	const [loaded, load] = useState(false);
	const [creating, setCreating] = useState(false);
	const router = useRouter(),
		pathname = usePathname();
	const { change } = useSourceDirectory(false);
	useEffect(() => {
		if (learnPath.current && learnPath.current !== pathname && !location.hash.startsWith("#notes/")) {
			setActive(false);
			show(undefined);
			setPdf(false);
			void book.flush();
		}
		learnPath.current = pathname;
	}, [book, pathname]);
	const note = book.find(selected);
	const parent = note ? note.parent : selected || null;
	const folder = book.data.folders.find((f) => f.id === parent);
	const refresh = () => {
		if (active || panel || book.ready) void book.refresh();
	};
	useServerEvent("notebook-changed", refresh);
	useServerEvent("sources-changed", refresh);
	useServerEvent("chats-changed", refresh);
	useServerResync(refresh);
	function go(id: string, history = true) {
		void book.flush();
		select(id);
		search("");
		show(undefined);
		setPdf(false);
		if (history && active) window.history.pushState(window.history.state, "", "#notes/" + id);
	}
	function mode(next: boolean, target?: string) {
		if (next === active && target === undefined) return;
		void book.flush();
		if (next) {
			const id = target ?? (panel?.container.closest("[hidden]") ? undefined : panel?.id) ?? selected;
			go(id, false);
			void book.refresh();
			window.history.pushState(window.history.state, "", "#notes/" + id);
		} else {
			window.history.pushState(window.history.state, "", location.pathname + location.search);
			show(undefined);
			setPdf(false);
		}
		setActive(next);
	}
	function close(id: string) {
		setOpen((old) => old.filter((v) => v !== id));
		if (id === selected) go(parent ?? "");
	}
	async function create(destination = parent, inside = false) {
		if (creating) return;
		setCreating(true);
		const id = await book.action({ action: "create", parent: destination });
		setCreating(false);
		if (id) {
			if (inside) setPanel((p) => p && { ...p, id });
			else go(id);
		}
	}
	useEffect(() => {
		const saved = localStorage.getItem("lh:workspace");
		if (saved)
			try {
				const data = JSON.parse(saved);
				select(data.selected);
				setOpen(data.open);
				expand(data.expanded);
			} catch {
				/* ignore a damaged view preference */
			}
		const history = () => {
			const next = location.hash.startsWith("#notes/");
			setActive(next);
			show(undefined);
			setPdf(false);
			if (next) {
				select(location.hash.slice(7));
				void book.refresh();
			}
			void book.flush();
		};
		history();
		load(true);
		const flush = () => void book.flush();
		const host = window as Window & { flushNotebook?: () => Promise<boolean> };
		host.flushNotebook = () => book.settle();
		const leave = (e: BeforeUnloadEvent) => {
			if (book.dirty.size) {
				flush();
				e.preventDefault();
				e.returnValue = true;
			}
		};
		const mount = (event: Event) => {
			const { container, session, signal, append } = (event as CustomEvent).detail;
			if (append !== undefined) {
				book.session(session, append);
				return;
			}
			if (signal.aborted) return;
			setPanel({ container, session, id: "" });
			book.session(session, undefined, (id) => setPanel((p) => (p && p.container === container ? { ...p, id } : p)));
			signal.addEventListener(
				"abort",
				() => {
					flush();
					setPanel((p) => (p?.container === container ? undefined : p));
				},
				{ once: true },
			);
		};
		window.addEventListener("lh:note-panel", mount);
		window.addEventListener("hashchange", history);
		window.addEventListener("popstate", history);
		window.addEventListener("blur", flush);
		window.addEventListener("pagehide", flush);
		window.addEventListener("beforeunload", leave);
		document.addEventListener("visibilitychange", flush);
		return () => {
			delete host.flushNotebook;
			window.removeEventListener("lh:note-panel", mount);
			window.removeEventListener("hashchange", history);
			window.removeEventListener("popstate", history);
			window.removeEventListener("blur", flush);
			window.removeEventListener("pagehide", flush);
			window.removeEventListener("beforeunload", leave);
			document.removeEventListener("visibilitychange", flush);
		};
	}, [book]);
	useEffect(() => {
		if (!loaded) return;
		localStorage.setItem("lh:workspace", JSON.stringify({ open, selected, expanded }));
	}, [open, selected, expanded, loaded]);
	useEffect(() => {
		if (!active || !book.ready) return;
		const ids = book.data.folders;
		if (!selected && pathname.startsWith("/chat/") && !localStorage.getItem("lh:notes-visited")) {
			localStorage.setItem("lh:notes-visited", "1");
			const initial = book.data.sessions[pathname.slice(6)];
			if (initial) go(initial);
		}
		if (selected && !book.find(selected) && !ids.some((f) => f.id === selected)) go("");
		setOpen((old) =>
			Array.from(new Set([...old, ...(book.find(selected) ? [selected] : [])])).filter((id) => book.find(id)),
		);
		const ancestors: string[] = [];
		let p = parent;
		while (p && !ancestors.includes(p)) {
			ancestors.push(p);
			p = ids.find((f) => f.id === p)?.parentId ?? null;
		}
		expand((old) => Array.from(new Set([...old, ...ancestors])));
	}, [active, selected, parent, book.ready, book.data]);
	useEffect(() => {
		if (!active) return;
		const handle = (e: KeyboardEvent) => {
			if (document.querySelector('[role="dialog"]') || dialog || pdf) return;
			if (e.key === "Escape" && !(e.target as HTMLElement)?.closest?.(".tiptap,#note-search,input,textarea")) {
				e.preventDefault();
				e.stopImmediatePropagation();
				return;
			}
			const action = actionForBinding(eventBinding(e));
			if (action === "new-session") void create();
			else if (action === "close-right-panel-tab" && note) close(note.id);
			else if (action === "export-note" && note) setPdf(true);
			else if (action === "sessions-search") document.getElementById("note-search")?.focus();
			else if (action === "jump-graph") {
				mode(false);
				router.push("/");
			} else return;
			e.preventDefault();
			e.stopImmediatePropagation();
		};
		window.addEventListener("keydown", handle, true);
		return () => window.removeEventListener("keydown", handle, true);
	});
	return {
		book,
		creating,
		active,
		mode,
		open,
		setOpen,
		expanded,
		expand,
		query,
		search,
		selected,
		note,
		parent,
		folder,
		go,
		create,
		close,
		dialog,
		show,
		pdf,
		setPdf,
		panel,
		setPanel,
		router,
		change,
	};
}
const Context = createContext<ReturnType<typeof useWorkspace> | null>(null);
export function useBook() {
	return useContext(Context)!;
}
export function NotebookProvider({ children }: { children: React.ReactNode }) {
	const value = useWorkspace();
	const { book, panel, active, setPanel, mode } = value;
	const current = panel && book.find(panel.id);
	return (
		<Context.Provider value={value}>
			{children}
			{panel &&
				!active &&
				createPortal(
					<div className="fn-panel flex h-full min-h-0 flex-col">
						<div className="flex items-center gap-1 border-b p-2 text-xs">
							<select
								aria-label="Choose note"
								className="min-w-0 flex-1 bg-background"
								value={panel.id}
								onChange={(e) => {
									const id = e.target.value;
									void book.flush();
									if (id === "new") void value.create(book.data.sessions[panel.session] ?? null, true);
									else if (id === "default") book.session(panel.session, undefined, (id) => setPanel({ ...panel, id }));
									else setPanel({ ...panel, id });
								}}
							>
								<option value="default">Session note</option>
								<option value="new">New note…</option>
								{book.data.notes.map((n) => (
									<option key={n.id} value={n.id}>
										{n.title}
										{n.session === panel.session ? " · Session" : ""}
									</option>
								))}
							</select>
							<button onClick={() => mode(true, panel.id)}>Take Notes</button>
						</div>
						{current ? (
							<Writer key={current.id} note={current} compact />
						) : (
							<span className="p-3 text-xs">Open a session note or choose a note above.</span>
						)}
					</div>,
					panel.container,
				)}
			{value.dialog && <LibraryDialog />}
			{book.error && (
				<div
					role="alert"
					className="fixed bottom-4 right-4 z-[200] max-w-md rounded-md border bg-popover p-3 text-sm shadow-lg"
				>
					{book.error}
					<div className="mt-2 flex gap-3">
						<button
							onClick={() => {
								book.error = "";
								book.notify();
								void book.flush().then(() => book.refresh());
							}}
						>
							Retry
						</button>
						{[...book.dirty].map((id) => (
							<React.Fragment key={id}>
								<button onClick={() => void navigator.clipboard.writeText(JSON.stringify(book.find(id)))}>
									Copy draft
								</button>
								<button onClick={() => void book.reload(id)}>Load saved note</button>
							</React.Fragment>
						))}
						<button
							onClick={() => {
								book.error = "";
								book.notify();
							}}
						>
							Dismiss
						</button>
					</div>
				</div>
			)}
		</Context.Provider>
	);
}
export function ModeSwitch() {
	const { active, mode } = useBook();
	return (
		<div
			role="group"
			aria-label="Workspace"
			className="lh-no-drag relative mx-3 mb-2 flex shrink-0 gap-0.5 rounded-md border border-border/60 bg-background p-0.5"
		>
			<div
				className={
					"absolute inset-y-0.5 left-0.5 w-[calc(50%-3px)] rounded-sm bg-accent motion-safe:transition-transform " +
					(active ? "translate-x-[calc(100%+2px)]" : "")
				}
			/>
			{["Learn", "Take Notes"].map((label, i) => (
				<button
					key={label}
					aria-pressed={active === !!i}
					onClick={() => mode(!!i)}
					onKeyDown={(e) => {
						if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
							e.preventDefault();
							(e.currentTarget.parentNode!.querySelectorAll("button")[1 - i] as HTMLElement).focus();
							mode(!active);
						}
					}}
					className={
						"relative min-w-0 flex-1 truncate rounded-sm px-2 py-1 text-[11px] uppercase tracking-wider transition-colors " +
						(active === !!i ? "text-foreground" : "text-muted-foreground hover:text-foreground")
					}
				>
					{label}
				</button>
			))}
		</div>
	);
}
export function MainNotes() {
	const { active, note, book, creating } = useBook();
	if (!active) return null;
	return (
		<main className="relative flex min-w-0 flex-1 flex-col bg-background">
			{!book.ready || creating ? (
				<div className="p-4">Loading…</div>
			) : note ? (
				<Writer key={note.id} note={note} />
			) : (
				<LibraryView />
			)}
		</main>
	);
}
export { Tree };
