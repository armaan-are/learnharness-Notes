"use client";
import { useRef, useState, type CSSProperties } from "react";
import { ImagePlus, Undo2, Redo2, SquarePen, MoreHorizontal, FileDown, FileCode } from "lucide-react";
import type { Editor } from "@tiptap/react";
import { inks, palette, markdown, type Entry } from "@/src/core";
import { Button } from "../ui/button";
import { SidebarToggle } from "../sidebar";
import { useBook } from "./workspace";
import { Column, insertImages } from "./editor";
import { Back } from "./library";
import dynamic from "next/dynamic";
const Preview = dynamic(() => import("./preview"), { ssr: false });
export default function Writer({ note, compact = false }: { note: Entry; compact?: boolean }) {
	const { book, create, show, pdf, setPdf } = useBook();
	const [side, setSide] = useState(book.cursors.get(note.id)?.side ?? 0);
	const [title, rename] = useState<string>();
	const [picker, pick] = useState(false);
	const editors = useRef<Editor[]>([]);
	const input = useRef<HTMLInputElement>(null);
	const body = useRef<HTMLDivElement>(null);
	const colorHistory = useRef<number[]>([]),
		future = useRef<number[]>([]);
	const finish = (name?: string) => {
		if (name?.trim()) book.edit(note.id, { title: name.trim() });
		rename(undefined);
	};
	const undo = (redo = false) => {
		const editor = editors.current[side];
		if (!editor) return;
		const from = redo ? future : colorHistory,
			to = redo ? colorHistory : future;
		const color = from.current.pop();
		if (color !== undefined) {
			to.current.push(note.color);
			book.edit(note.id, { color });
		} else if (redo) editor.chain().focus().redo().run();
		else editor.chain().focus().undo().run();
	};
	function control(label: string, icon: React.ReactNode, action: () => void) {
		return (
			<Button
				variant="ghost"
				size="icon-sm"
				title={label}
				aria-label={label}
				onMouseDown={(e) => e.preventDefault()}
				onClick={action}
			>
				{icon}
			</Button>
		);
	}
	return (
		<>
			<header className={compact ? "relative flex flex-wrap items-center gap-1 border-b p-1" : "fn-header lh-drag"}>
				{compact ? (
					<div className="flex gap-1">
						{["Left", "Right"].map((name, i) => (
							<Button
								key={i}
								variant={i === side ? "secondary" : "ghost"}
								size="xs"
								onClick={() => {
									setSide(i);
									editors.current[i]?.commands.focus();
								}}
							>
								{name}
							</Button>
						))}
					</div>
				) : (
					<>
						<SidebarToggle />
						<Back to={note.parent} />
						{title === undefined ? (
							<button className="truncate text-sm font-medium" title="Rename note" onClick={() => rename(note.title)}>
								{note.title}
							</button>
						) : (
							<input
								className="min-w-0 rounded border bg-background px-2 py-1 text-sm"
								autoFocus
								value={title}
								onChange={(e) => rename(e.target.value)}
								onBlur={() => finish(title)}
								onKeyDown={(e) => {
									if (e.key === "Enter") finish(title);
									if (e.key === "Escape") {
										e.stopPropagation();
										rename(undefined);
									}
								}}
							/>
						)}
					</>
				)}
				<div className="flex-1" />
				{book.dirty.has(note.id) && (
					<span className="text-xs text-muted-foreground">{book.error ? "Unsaved" : "Saving…"}</span>
				)}
				{control("Undo", <Undo2 />, () => undo())}
				{control("Redo", <Redo2 />, () => undo(true))}
				<div className="lh-no-drag relative">
					{control(
						"Heading color",
						<span className="size-4 rounded-full border" style={{ background: palette[note.color] }} />,
						() => pick(!picker),
					)}
					{picker && (
						<>
							<div className="fixed inset-0 z-20" onClick={() => pick(false)} />
							<div className="absolute top-full right-0 z-30 grid w-44 grid-cols-5 gap-2 rounded-md border bg-popover p-3 shadow-lg">
								{palette.map((color, i) => (
									<button
										key={color}
										aria-label={
											[
												"White",
												"Coral",
												"Peach",
												"Gold",
												"Lime",
												"Green",
												"Mint",
												"Cyan",
												"Sky",
												"Blue",
												"Lavender",
												"Lilac",
												"Pink",
											][i]
										}
										className={"size-5 rounded-full border " + (i === note.color ? "ring-2 ring-ring" : "")}
										style={{ background: color }}
										onClick={() => {
											colorHistory.current.push(note.color);
											future.current = [];
											book.edit(note.id, { color: i });
											pick(false);
										}}
									/>
								))}
							</div>
						</>
					)}
				</div>
				{control("Insert image", <ImagePlus />, () => input.current?.click())}
				<input
					ref={input}
					type="file"
					hidden
					multiple
					accept="image/png,image/jpeg,image/webp,image/gif"
					onChange={(e) => {
						const files = Array.from(e.target.files ?? []);
						e.target.value = "";
						if (files.length && editors.current[side])
							void insertImages(editors.current[side]!, files).catch(book.fail);
					}}
				/>
				{control("Insert Markdown", <FileCode />, () =>
					editors.current[side]
						?.chain()
						.focus()
						.insertContent([markdown(""), { type: "paragraph" }])
						.run(),
				)}
				{!compact && (
					<>
						<Button variant="ghost" size="sm" onClick={() => setPdf(true)}>
							<FileDown />
							PDF
						</Button>
						{control("New note", <SquarePen />, () => void create())}
						{control("More actions", <MoreHorizontal />, () => show({ kind: "menu", id: note.id }))}
					</>
				)}
			</header>
			<div
				ref={body}
				className={"fn-page " + (compact ? "fn-small fn-side-" + side : "")}
				style={{ "--fn-light": inks[note.color], "--fn-dark": palette[note.color] } as CSSProperties}
			>
				{([0, 1] as const).map((i) => (
					<Column
						key={i + ":" + (book.resets.get(note.id) ?? 0)}
						note={note}
						side={i}
						onReady={(e) => {
							editors.current[i] = e;
						}}
						focus={() => setSide(i)}
					/>
				))}
			</div>
			{pdf && !compact && body.current && <Preview source={body.current} note={note} close={() => setPdf(false)} />}
		</>
	);
}
