"use client";
import React, { useRef, useState } from "react";
import {
	Wrench,
	CircleDollarSign,
	GraduationCap,
	Globe,
	Book,
	Atom,
	Code,
	Star,
	Folder,
	Pencil,
	Pen,
	Braces,
	Terminal,
	Music,
	Popcorn,
	Brush,
	Palette,
	Stethoscope,
	HeartPulse,
	Leaf,
	Briefcase,
	ChartBar,
	Medal,
	Dumbbell,
	Notebook,
	Scale,
	Earth,
	Plane,
	PawPrint,
	FlaskConical,
	Brain,
	Heart,
	Carrot,
	Camera,
	House,
	Lightbulb,
	Calendar,
	University,
	Users,
	Laptop,
	FileText,
	ChevronRight,
	Plus,
	X,
	Search,
	MoreHorizontal,
	ChevronLeft,
	FolderPlus,
	SquarePen,
	Import,
} from "lucide-react";
import { compareNotes, tints, textOf, type Entry } from "@/src/core";
import type { SourceFolder } from "@/src/core";
import { useBook } from "./workspace";
import { sidebarNameFont } from "../sidebar-folders";
import { useAppearance } from "../settings/appearance";
import { SidebarToggle } from "../sidebar";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { createPortal } from "react-dom";
const icons = [
	Wrench,
	CircleDollarSign,
	GraduationCap,
	Globe,
	Book,
	Atom,
	Code,
	Star,
	Folder,
	Pencil,
	Pen,
	Braces,
	Terminal,
	Music,
	Popcorn,
	Brush,
	Palette,
	Stethoscope,
	HeartPulse,
	Leaf,
	Briefcase,
	ChartBar,
	Medal,
	Dumbbell,
	Notebook,
	Scale,
	Earth,
	Plane,
	PawPrint,
	FlaskConical,
	Brain,
	Heart,
	Carrot,
	Camera,
	House,
	Lightbulb,
	Calendar,
	University,
	Users,
	Laptop,
];
type Item = SourceFolder | Entry;
function Glyph({ item, size = 15 }: { item: Item; size?: number }) {
	const group = "name" in item && !item.parentId;
	const Icon = "title" in item ? FileText : group ? (icons[item.icon ?? 8] ?? Folder) : Folder;
	return (
		<Icon
			size={size}
			className="shrink-0 text-muted-foreground"
			style={{ color: group ? tints[item.tint ?? 5] : undefined }}
		/>
	);
}
const title = (i: Item) => ("title" in i ? i.title : i.name);
const searchCache = new WeakMap<Entry["columns"], string>();
function matches(note: Entry, term: string) {
	let text = searchCache.get(note.columns);
	if (text === undefined) {
		text = note.columns.map(textOf).join("\n").toLowerCase();
		searchCache.set(note.columns, text);
	}
	return text.includes(term);
}
function useRows() {
	const w = useBook();
	const {
		appearance: { compactSessionList },
	} = useAppearance();
	const { book, go, show, expand, expanded, setOpen } = w;
	const timer = useRef<number>(0);
	const children = (parent: string | null): Item[] => [
		...book.data.folders
			.filter((f) => f.parentId === parent)
			.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
		...book.data.notes.filter((n) => n.parent === parent).sort(compareNotes),
	];
	function drop(parent: string | null, before?: string, list = false) {
		const leave = (e: React.DragEvent) => {
			e.currentTarget.removeAttribute("data-over");
			clearTimeout(timer.current);
		};
		return {
			onDragOver(e: React.DragEvent) {
				if (!e.dataTransfer.types.includes("application/x-lh-note")) return;
				e.preventDefault();
				e.stopPropagation();
				if (!e.currentTarget.hasAttribute("data-over")) {
					e.currentTarget.setAttribute("data-over", "");
					clearTimeout(timer.current);
					if (parent && !before && !list)
						timer.current = window.setTimeout(() => expand((old) => [...new Set([...old, parent])]), 550);
				}
			},
			onDragLeave(e: React.DragEvent) {
				if (!e.currentTarget.contains(e.relatedTarget as Node)) leave(e);
			},
			onDrop(e: React.DragEvent) {
				e.stopPropagation();
				e.preventDefault();
				leave(e);
				const id = e.dataTransfer.getData("application/x-lh-note");
				if (!book.find(id) || id === before) return;
				if (list)
					setOpen((old) => {
						const next = old.filter((v) => v !== id);
						next.splice(before ? next.indexOf(before) : next.length, 0, id);
						return next;
					});
				else void book.action({ action: "move", id, parent, before });
			},
		};
	}
	function props(item: Item, list = false) {
		const isNote = "title" in item;
		return {
			...drop(isNote ? item.parent : item.id, isNote ? item.id : undefined, list),
			draggable: isNote,
			onDragStart: (e: React.DragEvent) => e.dataTransfer.setData("application/x-lh-note", item.id),
			onContextMenu: (e: React.MouseEvent) => {
				e.preventDefault();
				show({ kind: "menu", id: item.id, x: e.clientX, y: e.clientY });
			},
		};
	}
	function row(item: Item, depth = 0, list = false, result = false): React.ReactNode {
		const id = item.id,
			isFolder = "name" in item,
			visible = expanded.includes(id);
		const location = book.data.folders.find((f) => f.id === (isFolder ? item.parentId : item.parent));
		return (
			<React.Fragment key={id}>
				<div
					{...props(item, list)}
					className={
						"fn-row group flex items-center gap-1 rounded-md pr-1 text-sm hover:bg-accent " +
						(w.selected === id ? "bg-accent" : "")
					}
					style={{ paddingLeft: depth * 13 + 4 }}
				>
					{isFolder && !result ? (
						<button
							aria-label={visible ? "Collapse" : "Expand"}
							aria-expanded={visible}
							onClick={() => expand((old) => (visible ? old.filter((v) => v !== id) : [...old, id]))}
						>
							<ChevronRight size={14} className={visible ? "rotate-90" : ""} />
						</button>
					) : (
						!list && !result && <span className="w-3.5" />
					)}
					<button
						className={
							"flex min-w-0 flex-1 items-center gap-2 text-left " +
							(compactSessionList ? "py-0.5 " : "py-1.5 ") +
							sidebarNameFont(compactSessionList)
						}
						onClick={() => go(id)}
					>
						<Glyph item={item} />
						<span className="truncate">
							{title(item)}
							{result && location && <small className="block truncate text-muted-foreground">{location.name}</small>}
						</span>
					</button>
					<button
						className="p-1 opacity-0 group-hover:opacity-100 focus:opacity-100"
						aria-label={list ? "Close note" : "More actions"}
						onClick={(e) => (list ? w.close(id) : show({ kind: "menu", id, x: e.clientX, y: e.clientY }))}
					>
						{list ? <X size={14} /> : <MoreHorizontal size={14} />}
					</button>
				</div>
				{visible && isFolder && !result && children(id).map((i) => row(i, depth + 1))}
			</React.Fragment>
		);
	}
	return { row, children, props, drop };
}
export function Tree() {
	const { book, query, search, show, open } = useBook();
	const { row, children, drop } = useRows();
	const term = query.trim().toLowerCase();
	const results = term
		? [...book.data.folders, ...book.data.notes].filter(
				(i) => title(i).toLowerCase().includes(term) || ("columns" in i && matches(i, term)),
			)
		: [];
	return (
		<div className="flex min-h-0 flex-1 flex-col px-3">
			<div className="relative my-1">
				<Search className="absolute top-2.5 left-2 size-3.5 text-muted-foreground" />
				<Input
					id="note-search"
					className="h-8 pl-7 text-sm"
					placeholder="Search"
					value={query}
					onChange={(e) => search(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Escape") {
							e.stopPropagation();
							search("");
						}
					}}
				/>
				{query && (
					<button className="absolute top-2 right-2" aria-label="Clear search" onClick={() => search("")}>
						<X size={14} />
					</button>
				)}
			</div>
			<div className="fn-tree flex-1 overflow-auto" {...drop(null)}>
				{term ? (
					<>
						<h3>{results.length ? "Results" : "No results"}</h3>
						{results.map((i) => row(i, 0, false, true))}
					</>
				) : (
					<>
						<div {...drop(null, undefined, true)} className="min-h-12 pb-2">
							<h3>Open Notes</h3>
							{open.map((id) => {
								const n = book.find(id);
								return n && row(n, 0, true);
							})}
						</div>
						<h3>
							Groups{" "}
							<button title="New group" aria-label="New group" onClick={() => show({ kind: "group", parent: null })}>
								<Plus size={15} />
							</button>
						</h3>
						{children(null).map((i) => row(i))}
					</>
				)}
			</div>
			<button
				className="my-2 flex items-center gap-2 px-2 text-xs text-muted-foreground hover:text-foreground"
				onClick={() => show({ kind: "import" })}
			>
				<Import size={14} />
				Import notes
			</button>
		</div>
	);
}
export function Back({ to }: { to: string | null }) {
	const { go } = useBook(),
		{ drop } = useRows();
	return (
		<Button {...drop(to)} size="icon" variant="ghost" title="Back to parent" onClick={() => go(to ?? "")}>
			<ChevronLeft />
		</Button>
	);
}
export function LibraryView() {
	const { parent, folder, go, show, create } = useBook();
	const { children, props, drop } = useRows();
	const entries = children(parent);
	return (
		<>
			<header className="fn-header lh-drag">
				<SidebarToggle />
				{folder && <Back to={folder.parentId} />}
				<button className="truncate font-medium" onClick={() => folder && show({ kind: "rename", id: folder.id })}>
					{folder?.name ?? "Groups"}
				</button>
				<div className="flex-1" />
				<Button
					variant="ghost"
					size="icon"
					title={folder ? "New folder" : "New group"}
					onClick={() => show({ kind: folder ? "folder" : "group", parent })}
				>
					<FolderPlus />
				</Button>
				<Button variant="ghost" size="icon" title="New note" onClick={() => void create()}>
					<SquarePen />
				</Button>
				{folder && (
					<Button
						variant="ghost"
						size="icon"
						title="More actions"
						onClick={() => show({ kind: "menu", id: folder.id })}
					>
						<MoreHorizontal />
					</Button>
				)}
			</header>
			<div className="flex-1 overflow-auto p-6" {...drop(parent)}>
				{entries.length ? (
					<div className="grid grid-cols-[repeat(auto-fill,minmax(136px,1fr))] gap-4">
						{entries.map((i) => (
							<button
								key={i.id}
								{...props(i)}
								className="fn-row flex min-h-32 flex-col items-center justify-center gap-3 rounded-md p-2 text-sm hover:bg-accent"
								onClick={() => go(i.id)}
							>
								<Glyph size={44} item={i} />
								<span className="line-clamp-2 w-full break-words">{title(i)}</span>
							</button>
						))}
					</div>
				) : (
					<div className="flex h-full items-center justify-center gap-2">
						<Button variant="outline" onClick={() => show({ kind: folder ? "folder" : "group", parent })}>
							<FolderPlus />
							{folder ? "New Folder" : "New Group"}
						</Button>
						<Button variant="outline" onClick={() => void create()}>
							<SquarePen />
							New Note
						</Button>
					</div>
				)}
			</div>
		</>
	);
}
export function LibraryDialog() {
	const w = useBook();
	const { book, dialog, show, change, go } = w;
	const { kind, id, parent, x, y } = dialog!;
	const n = id ? book.find(id) : undefined,
		f = book.data.folders.find((f) => f.id === id);
	const [name, setName] = useState(n?.title ?? f?.name ?? "");
	const [icon, pick] = useState(f?.icon ?? 8),
		[tint, color] = useState(f?.tint ?? 5);
	const [busy, setBusy] = useState(false);
	const [bundle, prepare] = useState<{
		items: Array<{ id: string; title: string; kind: string }>;
		open: string[];
		selected?: string;
		errors?: string[];
	}>();
	const group = kind === "group" || (!!f && !f.parentId);
	const close = () => show(undefined);
	async function run(fn: () => Promise<void>) {
		setBusy(true);
		try {
			await fn();
			close();
		} catch (e) {
			book.fail(e);
		} finally {
			setBusy(false);
		}
	}
	const menu = (label: string, action: () => void) => (
		<button type="button" onClick={action} className="block w-full rounded-sm px-2 py-1.5 text-left hover:bg-accent">
			{label}
		</button>
	);
	const finish = async () => {
		if (kind === "delete" && id) {
			if (n) {
				await book.save(id);
				if (book.dirty.has(id)) return;
				if (await book.action({ action: "trash", id, note: book.find(id) })) w.close(id);
			} else {
				await change({ action: "delete-folder", id });
				if (w.selected === id) go(f?.parentId ?? "");
				await book.refresh();
			}
		} else if (kind === "import") {
			if (!bundle) {
				await book.action({ action: "legacy" });
				return;
			}
			const result = await book.action({ action: "import", items: bundle.items, id: "import" });
			if (result) {
				w.setOpen((old) => [...new Set([...old, ...bundle.open.map((i) => "swift_" + i)])]);
				go(bundle.selected ? "swift_" + bundle.selected : "");
			}
		} else if (name.trim()) {
			if (n) {
				book.edit(n.id, { title: name.trim() });
				await book.save(n.id);
				return;
			}
			const target = id ?? (await change({ action: "create-folder", name, parentId: parent ?? null }));
			if (id) await change({ action: "rename-folder", name, id });
			if (group && target) await book.action({ action: "style", id: target, icon, tint });
			await book.refresh();
			if (!id && target) go(target);
		}
	};
	function destinations(parent: string | null, depth: number): React.ReactNode {
		return book.data.folders
			.filter((v) => v.parentId === parent && v.id !== id)
			.map((v) => (
				<div key={v.id} style={{ paddingLeft: depth ? 12 : 0 }}>
					{menu(v.name, () => move(v.id))}
					{destinations(v.id, depth + 1)}
				</div>
			));
	}
	const move = (target: string | null) =>
		void run(async () => {
			if (n) await book.action({ action: "move", id, parent: target });
			else if (id) {
				await change({ action: "move", id, kind: "folder", parentId: target });
				await book.refresh();
			}
		});
	return createPortal(
		<div
			className={"fixed inset-0 z-[130] flex items-center justify-center " + (kind === "menu" ? "" : "bg-black/30")}
			onMouseDown={(e) => {
				if (e.target === e.currentTarget) close();
			}}
			onKeyDown={(e) => {
				if (e.key === "Escape") {
					e.stopPropagation();
					close();
				}
			}}
		>
			<form
				role="dialog"
				aria-label={kind}
				ref={(el) => {
					if (el && !el.contains(document.activeElement)) el.focus();
				}}
				tabIndex={-1}
				onSubmit={(e) => {
					e.preventDefault();
					void run(finish);
				}}
				className={
					"max-h-[80vh] overflow-auto rounded-lg border bg-popover text-sm text-popover-foreground shadow-lg outline-none " +
					(kind === "menu" ? "w-52 p-1" : "w-96 max-w-[94vw] space-y-4 p-5")
				}
				style={
					kind === "menu"
						? {
								position: "absolute",
								left: Math.max(0, Math.min(x ?? innerWidth - 230, innerWidth - 216)),
								top: Math.max(0, Math.min(y ?? 56, innerHeight - 310)),
							}
						: undefined
				}
			>
				{kind === "menu" ? (
					<>
						{menu(group ? "Edit Group…" : "Rename…", () => show({ kind: "rename", id }))}
						{f &&
							menu("New Note", () => {
								close();
								void w.create(f.id);
							})}
						{f && menu("New Folder…", () => show({ kind: "folder", parent: id }))}
						{menu("Move to…", () => show({ kind: "move", id }))}
						{n?.session &&
							!n.follow &&
							menu("Follow session folder", () => {
								close();
								void book.action({ action: "follow", id });
							})}
						{n?.session &&
							menu("Open session", () => {
								close();
								w.mode(false);
								w.router.push("/chat/" + n.session);
							})}
						{n &&
							w.open.includes(n.id) &&
							menu("Close Note", () => {
								close();
								w.close(n.id);
							})}
						{menu("Delete…", () => show({ kind: "delete", id }))}
					</>
				) : kind === "move" ? (
					<>
						<h2>Move to</h2>
						{menu("Top level", () => move(null))}
						{destinations(null, 0)}
					</>
				) : (
					<>
						{kind === "delete" ? (
							<>
								<h2>Delete “{name}”?</h2>
								<p>{n ? "The note and images will move to notebook Trash." : "Only empty folders can be removed."}</p>
							</>
						) : kind === "import" ? (
							<>
								<h2>Import notes</h2>
								<p>{book.data.legacy.length} Markdown session notes available. Originals are preserved.</p>
								<label>
									Functional Note bundle
									<Input
										type="file"
										accept=".json"
										onChange={async (e) => {
											try {
												const data = JSON.parse(await e.target.files![0]!.text());
												if (
													!Array.isArray(data.items) ||
													!Array.isArray(data.open) ||
													data.items.some((i: Item) => !i || typeof i.id !== "string") ||
													(data.errors && !Array.isArray(data.errors))
												)
													throw Error("Choose a converted library.");
												prepare(data);
											} catch (e) {
												book.fail(e);
											}
										}}
									/>
								</label>
								{bundle && (
									<p>
										{bundle.items.length} items.{" "}
										{bundle.items.filter((i) => book.data.folders.some((f) => f.name === i.title)).length} matching
										folder names will stay separate. {bundle.errors?.join(" ")}
									</p>
								)}
							</>
						) : (
							<>
								<h2>{id ? (group ? "Edit Group" : "Rename") : group ? "New Group" : "New Folder"}</h2>
								<Input autoFocus required placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
								{group && (
									<>
										<div className="grid grid-cols-8 gap-1">
											{icons.map((Icon, i) => (
												<button
													type="button"
													key={i}
													title={Icon.displayName}
													className={"rounded-md p-2 hover:bg-accent " + (icon === i ? "bg-accent" : "")}
													onClick={() => pick(i)}
												>
													<Icon size={17} color={tints[tint]} />
												</button>
											))}
										</div>
										<div className="flex justify-around">
											{tints.map((t, i) => (
												<button
													type="button"
													key={i}
													title={["Gray", "Red", "Orange", "Yellow", "Green", "Blue", "Purple", "Pink"][i]}
													onClick={() => color(i)}
													className={"size-5 rounded-full " + (tint === i ? "ring-2 ring-ring ring-offset-2" : "")}
													style={{ background: t }}
												/>
											))}
										</div>
									</>
								)}
							</>
						)}
						<div className="flex justify-end gap-2">
							<Button type="button" variant="ghost" onClick={close}>
								Cancel
							</Button>
							<Button
								type="submit"
								disabled={
									busy || (kind === "import" ? !bundle && !book.data.legacy.length : kind !== "delete" && !name.trim())
								}
							>
								{kind === "delete" ? "Delete" : kind === "import" ? "Import" : id ? "Save" : "Create"}
							</Button>
						</div>
					</>
				)}
			</form>
		</div>,
		document.body,
	);
}
