"use client";
/* Local image attachments are rendered directly to support resizing and private offline use. */
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import {
	EditorContent,
	useEditor,
	Extension,
	Node,
	NodeViewWrapper,
	ReactNodeViewRenderer,
	type ReactNodeViewProps,
	type Editor,
	type JSONContent,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import Image from "@tiptap/extension-image";
import { HostMarkdown } from "../host-markdown";
import { useBook } from "./workspace";
import { type Entry } from "@/src/core";

function Source({ node, updateAttributes }: ReactNodeViewProps) {
	const [edit, toggle] = useState(false);
	return (
		<NodeViewWrapper className="my-1" contentEditable={false}>
			{edit ? (
				<textarea
					autoFocus
					aria-label="Markdown source"
					className="w-full resize-y rounded-md border bg-background p-2 font-mono text-sm"
					rows={Math.min(30, node.attrs.source.split("\n").length + 2)}
					value={node.attrs.source}
					onChange={(e) => updateAttributes({ source: e.target.value })}
					onBlur={() => toggle(false)}
					onKeyDown={(e) => {
						e.stopPropagation();
						if (e.key === "Escape") toggle(false);
					}}
				/>
			) : (
				<div title="Edit Markdown" className="cursor-text" onClick={() => toggle(true)}>
					<HostMarkdown text={node.attrs.source || "Edit Markdown"} />
				</div>
			)}
		</NodeViewWrapper>
	);
}
// The first bullet can be indented even without a previous sibling.
const Indentation = Extension.create({
	name: "noteIndentation",
	addGlobalAttributes() {
		return [
			{
				types: ["paragraph", "listItem"],
				attributes: {
					indent: {
						default: 0,
						parseHTML: (element) => Number(element.dataset.indent) || 0,
						renderHTML: (attrs) =>
							attrs.indent ? { "data-indent": attrs.indent, style: "margin-left:" + attrs.indent + "px" } : {},
					},
				},
			},
		];
	},
});
const MarkdownBlock = Node.create({
	name: "markdownBlock",
	group: "block",
	atom: true,
	addAttributes() {
		return { source: { default: "" } };
	},
	parseHTML() {
		return [{ tag: "div[data-note-md]", getAttrs: (el) => ({ source: el.textContent }) }];
	},
	renderHTML({ node }) {
		return ["div", { "data-note-md": "" }, node.attrs.source];
	},
	addNodeView() {
		return ReactNodeViewRenderer(Source);
	},
});
function Photo({ node, updateAttributes, deleteNode, selected }: ReactNodeViewProps) {
	const [menu, show] = useState(false);
	const ref = useRef<HTMLImageElement>(null);
	const { book } = useBook();
	const width = (w: number | null) => {
		updateAttributes({ width: w, height: null });
		show(false);
	};
	async function copy() {
		const image = ref.current!,
			canvas = document.createElement("canvas");
		canvas.width = image.naturalWidth;
		canvas.height = image.naturalHeight;
		canvas.getContext("2d")!.drawImage(image, 0, 0);
		await navigator.clipboard.write([
			new ClipboardItem({
				"image/png": new Promise<Blob>((resolve, reject) =>
					canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error("Copy failed.")))),
				),
			}),
		]);
		show(false);
	}
	return (
		<NodeViewWrapper className="relative my-2" contentEditable={false}>
			<img
				ref={ref}
				alt={node.attrs.alt ?? "Note image"}
				draggable={false}
				className={"h-auto max-w-full cursor-ew-resize " + (selected ? "outline-2 outline-ring" : "")}
				style={{ width: node.attrs.width ?? "auto" }}
				src={node.attrs.src}
				onContextMenu={(e) => {
					e.preventDefault();
					show(true);
				}}
				onPointerDown={(e) => {
					if (e.button !== 0) return;
					const el = e.currentTarget,
						x = e.clientX,
						w = el.width;
					el.setPointerCapture(e.pointerId);
					el.onpointermove = (ev) => {
						if (Math.abs(ev.clientX - x) > 3)
							el.style.width = Math.min(el.parentElement!.clientWidth, Math.max(32, w + ev.clientX - x)) + "px";
					};
					el.onpointerup = (ev) => {
						el.onpointermove = el.onpointerup = null;
						if (Math.abs(ev.clientX - x) > 3) width(el.width);
						else show(!menu);
					};
				}}
			/>
			{menu && (
				<>
					<div className="fixed inset-0 z-20" onClick={() => show(false)} />
					<div className="absolute top-0 left-0 z-30 flex flex-col rounded-md border bg-popover p-1 text-sm shadow-md">
						{[25, 50, 75, 100, 0].map((p) => (
							<button
								className="px-3 py-1 text-left hover:bg-accent"
								key={p}
								onClick={() => width(p ? Math.round((ref.current!.parentElement!.clientWidth * p) / 100) : null)}
							>
								{p === 100 ? "Fit to Column" : p ? p + "%" : "Original Size"}
							</button>
						))}
						<button className="px-3 py-1 text-left hover:bg-accent" onClick={() => void copy().catch(book.fail)}>
							Copy Image
						</button>
						<button className="px-3 py-1 text-left hover:bg-accent" onClick={deleteNode}>
							Remove Image
						</button>
					</div>
				</>
			)}
		</NodeViewWrapper>
	);
}
const Picture = Image.extend({
	addNodeView() {
		return ReactNodeViewRenderer(Photo);
	},
}).configure({ allowBase64: true });
export async function insertImages(editor: Editor, files: File[]) {
	const images = await Promise.all(
		files.map(
			(file) =>
				new Promise<JSONContent>((resolve, reject) => {
					if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type))
						return reject(Error("Choose PNG, JPEG, GIF or WebP images."));
					const reader = new FileReader();
					reader.onload = () => resolve({ type: "image", attrs: { src: reader.result, alt: file.name } });
					reader.onerror = () => reject(reader.error);
					reader.readAsDataURL(file);
				}),
		),
	);
	if (editor.isDestroyed) throw Error("Reopen the note to insert images.");
	editor.chain().focus().insertContent(images).run();
}
function after(editor: Editor, depth: number) {
	const { $from } = editor.state.selection;
	const pos = $from.after(depth);
	const chain = editor.chain();
	if (editor.state.doc.nodeAt(pos)?.type.name !== "paragraph") chain.insertContentAt(pos, { type: "paragraph" });
	return chain.setTextSelection(pos + 1).run();
}
export function command(editor: Editor, e: KeyboardEvent) {
	if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return false;
	const { empty, $from, from } = editor.state.selection;
	const before = $from.parent.textBetween(0, $from.parentOffset, "", "\ufffc");
	const code = editor.isActive("codeBlock"),
		table = editor.isActive("table");
	if (code && e.key === "Escape") return after(editor, $from.depth);
	if (e.key === "Enter" && editor.isActive("heading") && !e.shiftKey && empty && !before.endsWith("/h")) {
		const split = editor.chain().splitBlock().setParagraph().updateAttributes("paragraph", { indent: 22 });
		return split.run();
	}
	const indent = Number(editor.getAttributes("listItem").indent) || 0;
	if (
		indent > 0 &&
		empty &&
		editor.isActive("listItem") &&
		((e.key === "Enter" && !$from.parent.textContent) || (e.key === "Backspace" && $from.parentOffset === 0))
	) {
		return editor.commands.updateAttributes("listItem", { indent: Math.max(0, indent - 20) });
	}
	if (e.key === "Tab") {
		if (code) {
			if (!e.shiftKey) return editor.commands.insertContent({ type: "text", text: "    " });
			const count = before.match(/ {1,4}$/)?.[0].length ?? 0;
			if (count) editor.commands.deleteRange({ from: from - count, to: from });
			return true;
		}
		if (editor.isActive("listItem")) {
			let level = 0;
			for (let i = 1; i <= $from.depth; i++) if ($from.node(i).type.name === "listItem") level++;
			if (e.shiftKey) {
				if (indent) editor.commands.updateAttributes("listItem", { indent: Math.max(0, indent - 20) });
				else if (level > 1) editor.commands.liftListItem("listItem");
			} else if (level + indent / 20 < 7) {
				if (indent || !editor.commands.sinkListItem("listItem"))
					editor.commands.updateAttributes("listItem", { indent: indent + 20 });
			}
			return true;
		}
	}
	if (!empty || e.shiftKey || ![" ", "Enter"].includes(e.key)) return false;
	const token = before.match(/(\/list|\/[bcht])$/)?.[0];
	if (
		token &&
		(!code || token === "/c") &&
		(!table || token === "/b") &&
		(token === "/c" || token === "/b" || before === token) &&
		!(token === "/b" && editor.isActive("heading"))
	) {
		const chain = editor.chain().deleteRange({ from: from - token.length, to: from });
		if (token === "/h") return chain.setHeading({ level: 2 }).run();
		if (token === "/b") return chain.toggleBold().run();
		if (token === "/list") return chain.toggleBulletList().run();
		if (token === "/t") return chain.insertTable({ rows: 2, cols: 2, withHeaderRow: false }).run();
		if (code) {
			chain.run();
			return after(editor, $from.depth);
		}
		if (before !== token) chain.splitBlock();
		return chain.setCodeBlock().run();
	}
	if (table && e.key === "Enter") {
		for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === "table") return after(editor, d);
	}
	if (code && e.key === "Enter") return editor.commands.insertContent({ type: "text", text: "\n" });
	return false;
}
export function Column({
	note,
	side,
	onReady,
	focus,
}: {
	note: Entry;
	side: 0 | 1;
	onReady: (e: Editor) => void;
	focus: () => void;
}) {
	const { book } = useBook();
	const editor: Editor | null = useEditor({
		immediatelyRender: false,
		enableContentCheck: true,
		onContentError: () => book.fail(Error("Cannot open this document without losing content.")),
		extensions: [StarterKit.configure({ link: { openOnClick: false } }), TableKit, Picture, MarkdownBlock, Indentation],
		content: note.columns[side],
		editorProps: {
			attributes: {
				"aria-label": side ? "Right column" : "Left column",
				role: "textbox",
				"aria-multiline": "true",
				spellcheck: "true",
			},
			handleKeyDown(_, e) {
				if (editor && command(editor, e)) {
					e.stopPropagation();
					return true;
				}
				return false;
			},
			handlePaste(_, e) {
				if (!editor || !e.clipboardData) return false;
				if (editor.isActive("codeBlock")) {
					const text = e.clipboardData.getData("text/plain");
					return !text || editor.commands.insertContent({ type: "text", text });
				}
				if (e.clipboardData.getData("text/html").includes("data-pm-slice")) return false;
				const files = Array.from(e.clipboardData.files);
				if (files.length) {
					void insertImages(editor, files).catch(book.fail);
					return true;
				}
				const text = e.clipboardData.getData("text/plain");
				if (text && !/[\n\r]/.test(text)) return editor.commands.insertContent({ type: "text", text });
				if (text) {
					editor.commands.insertContent(
						text.split(/\r?\n/).map((t) => ({ type: "paragraph", content: t ? [{ type: "text", text: t }] : [] })),
					);
					return true;
				}
				return true;
			},
			handleDrop(view, e) {
				if (!editor || !e.dataTransfer?.files.length) return false;
				const point = view.posAtCoords({ left: e.clientX, top: e.clientY });
				if (point) editor.commands.setTextSelection(point.pos);
				void insertImages(editor, Array.from(e.dataTransfer.files)).catch(book.fail);
				return true;
			},
		},
		onFocus: () => focus(),
		onSelectionUpdate: ({ editor }) => {
			const { from, to } = editor.state.selection;
			book.cursors.set(note.id, { side, from, to });
		},
		onUpdate: ({ editor }) => {
			const n = book.find(note.id);
			if (!n) return;
			const columns: [JSONContent, JSONContent] = [...n.columns];
			columns[side] = editor.getJSON();
			book.edit(note.id, { columns });
		},
	});
	useEffect(() => {
		if (editor) {
			onReady(editor);
			// The host suppresses native Tab traversal in capture. Route the claimed
			// event directly, since ProseMirror ignores defaultPrevented keydowns.
			const dom = editor.view.dom;
			const tab = (event: KeyboardEvent) => {
				if (event.key !== "Tab" || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
				event.preventDefault();
				event.stopImmediatePropagation();
				if (command(editor, event)) return;
				if (editor.isActive("table")) {
					if (event.shiftKey) editor.commands.goToPreviousCell();
					else if (!editor.commands.goToNextCell()) editor.chain().addRowAfter().goToNextCell().run();
				} else if (!event.shiftKey) editor.commands.insertContent({ type: "text", text: "    " });
			};
			dom.addEventListener("keydown", tab, true);
			const cursor = book.cursors.get(note.id);
			if ((cursor?.side ?? 0) === side) {
				if (cursor && cursor.to < editor.state.doc.content.size) editor.commands.setTextSelection(cursor);
				editor.commands.focus(undefined, { scrollIntoView: false });
			}
			return () => dom.removeEventListener("keydown", tab, true);
		}
	}, [editor]);
	return <EditorContent className="fn-column" editor={editor} />;
}
