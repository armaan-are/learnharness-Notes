"use client";
/* The preview uses the same local PNG bytes embedded in the PDF. */
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toCanvas } from "html-to-image";
import { jsPDF } from "jspdf";
import { inks, palette, type Entry } from "@/src/core";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
const headings = "h1,h2,h3,h4,h5,h6";
type Options = {
	title: string;
	labels: string[];
	body: number;
	heading: number;
	color: number;
	dark: boolean;
	darken: boolean;
};
async function paginate(source: HTMLElement, settings: Options) {
	const box = document.createElement("div");
	box.className = "fn-column";
	const ink = settings.dark ? "#eee" : "#18202b",
		paper = settings.dark ? "#11151b" : "#ffffff";
	box.style.cssText =
		"position:absolute;left:-9000px;top:0;width:255px;color:" +
		ink +
		";background:" +
		paper +
		";font-size:" +
		settings.body +
		"px;line-height:1.45;overflow-wrap:anywhere";
	box.style.setProperty("--fn-heading", (settings.darken ? inks : palette)[settings.color]!);
	box.style.setProperty("--foreground", ink);
	box.style.setProperty("--muted", settings.dark ? "#252c35" : "#eff1f4");
	box.style.setProperty("--border", settings.dark ? "#525865" : "#bac1c9");
	document.body.appendChild(box);
	const sides: HTMLCanvasElement[][] = [];
	let index = 0;
	try {
		for (const column of source.querySelectorAll<HTMLElement>(".tiptap")) {
			const copy = column.cloneNode(true) as HTMLElement;
			copy.removeAttribute("class");
			copy.removeAttribute("contenteditable");
			copy.querySelectorAll("button,.ProseMirror-gapcursor,.ProseMirror-separator").forEach((el) => el.remove());
			copy
				.querySelectorAll(".ProseMirror-selectednode,.selectedCell")
				.forEach((el) => el.classList.remove("ProseMirror-selectednode", "selectedCell"));
			copy.querySelectorAll<HTMLElement>(headings).forEach((el) => {
				el.textContent = settings.labels[index++] ?? "";
				el.style.fontSize = settings.heading + "px";
			});
			copy.querySelectorAll("img").forEach((img) => {
				img.style.maxHeight = "675px";
				img.style.objectFit = "contain";
			});
			box.replaceChildren(copy);
			await Promise.all([...copy.querySelectorAll("img")].map((img) => img.decode()));
			await document.fonts.ready;
			const top = box.getBoundingClientRect().top;
			const spans: Array<[number, number]> = [];
			const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
			for (let text = walker.nextNode(); text; text = walker.nextNode()) {
				const range = document.createRange();
				range.selectNodeContents(text);
				for (const rect of range.getClientRects())
					spans.push([Math.floor(rect.top - top), Math.ceil(rect.bottom - top)]);
			}
			for (const el of copy.querySelectorAll("img,tr")) {
				const rect = el.getBoundingClientRect();
				if (rect.height < 685) spans.push([Math.floor(rect.top - top), Math.ceil(rect.bottom - top)]);
			}
			const pages: HTMLCanvasElement[] = [];
			const fullHeight = box.scrollHeight;
			for (let start = 0; start < fullHeight;) {
				let end = start + 686;
				for (;;) {
					const hit = spans.find(([a, b]) => a < end && b > end);
					if (!hit) break;
					end = hit[0];
				}
				if (end <= start) throw Error("Content does not fit. Try a smaller size.");
				copy.style.marginTop = -start + "px";
				pages.push(
					await toCanvas(box, {
						width: 255,
						height: end - start,
						backgroundColor: paper,
						pixelRatio: 2.5,
						skipFonts: true,
						style: {
							position: "static",
							overflow: "hidden",
							height: end - start + "px",
							display: "block",
							transform: "none",
						},
						filter: (el) => el.nodeName !== "BUTTON",
					}),
				);
				copy.style.marginTop = "";
				start = end;
			}
			sides.push(pages);
		}
		const count = Math.max(1, ...sides.map((p) => p.length));
		return Array.from({ length: count }, (_, page) => {
			const canvas = document.createElement("canvas");
			canvas.width = 1530;
			canvas.height = 1980;
			const ctx = canvas.getContext("2d")!;
			ctx.scale(2.5, 2.5);
			ctx.fillStyle = paper;
			ctx.fillRect(0, 0, 612, 792);
			ctx.fillStyle = ink;
			ctx.font = "600 13px system-ui";
			ctx.fillText(settings.title, 36, 38, 461);
			ctx.textAlign = "right";
			ctx.font = "11px system-ui";
			ctx.fillText(page + 1 + " / " + count, 576, 38);
			ctx.globalAlpha = 0.3;
			ctx.fillRect(36, 50, 540, 0.6);
			ctx.fillRect(306, 67, 0.5, 686);
			ctx.globalAlpha = 1;
			sides.forEach((pages, i) => {
				const image = pages[page];
				if (image) ctx.drawImage(image, 36 + 285 * i, 67, 255, image.height / 2.5);
			});
			return canvas.toDataURL("image/png");
		});
	} finally {
		box.remove();
	}
}

export default function Preview({ source, note, close }: { source: HTMLElement; note: Entry; close: () => void }) {
	const [original] = useState(() => ({
		title: note.title,
		labels: [...source.querySelectorAll(headings)].map((el) => el.textContent ?? ""),
		body: 11,
		heading: 18,
		color: note.color,
		darken: true,
		dark: false,
	}));
	const [o, set] = useState<Options>(original);
	const [pages, render] = useState<string[]>([]);
	const [fit, toggle] = useState(false),
		[issue, error] = useState("");
	const ref = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		ref.current?.showModal();
	}, []);
	useEffect(() => {
		let stale = false;
		render([]);
		error("");
		const timer = setTimeout(
			() =>
				paginate(source, o)
					.then((p) => {
						if (!stale) render(p);
					})
					.catch(() => {
						if (!stale) error("Cannot fit or render this content. Try smaller text or check images.");
					}),
			180,
		);
		return () => {
			clearTimeout(timer);
			stale = true;
		};
	}, [source, o]);
	async function save() {
		try {
			const doc = new jsPDF({ unit: "pt", format: "letter", compress: true });
			doc.setProperties({ title: o.title });
			pages.forEach((page, i) => {
				if (i) doc.addPage();
				doc.addImage(page, "PNG", 0, 0, 612, 792, undefined, "FAST");
			});
			const filename = (o.title.trim() || "Note").replace(/[\\/:*?"<>|]/g, "-") + ".pdf";
			if ("showSaveFilePicker" in window) {
				const picker = window.showSaveFilePicker as (opts: object) => Promise<FileSystemFileHandle>;
				const handle = await picker.call(window, {
					suggestedName: filename,
					types: [{ description: "PDF", accept: { "application/pdf": [".pdf"] } }],
				});
				const stream = await handle.createWritable();
				await stream.write(doc.output("blob"));
				await stream.close();
			} else doc.save(filename);
			close();
		} catch (e) {
			if ((e as Error).name !== "AbortError") error("Export failed. Check the destination and retry.");
		}
	}
	return createPortal(
		<dialog
			ref={ref}
			onCancel={close}
			className="m-auto h-[88vh] w-[92vw] max-w-6xl overflow-hidden rounded-lg border bg-background text-foreground backdrop:bg-black/40"
		>
			<div className="flex h-full flex-col text-sm">
				<header className="fn-header">
					<strong>PDF Preview</strong>
					<span className="flex-1 text-muted-foreground">
						{pages.length ? pages.length + (pages.length === 1 ? " page" : " pages") : "Preparing…"}
					</span>
					<Button variant="ghost" onClick={() => toggle(!fit)}>
						{fit ? "Fit Page" : "Fit Width"}
					</Button>
					<Button variant="ghost" onClick={() => set(original)}>
						Reset
					</Button>
				</header>
				<div className="flex min-h-0 flex-1">
					<section className="w-64 shrink-0 space-y-4 overflow-auto border-r p-4">
						<label>
							Page header
							<Input value={o.title} onChange={(e) => set({ ...o, title: e.target.value })} />
						</label>
						<label className="block">
							Paper{" "}
							<select
								className="bg-background"
								value={+o.dark}
								onChange={(e) => set({ ...o, dark: !!+e.target.value })}
							>
								<option value={0}>White</option>
								<option value={1}>Dark</option>
							</select>
						</label>
						{(["body", "heading"] as const).map((k) => (
							<label className="block" key={k}>
								{k === "body" ? "Body text" : "Headings"} · {o[k]} pt
								<input
									type="range"
									className="w-full"
									min={k === "body" ? 8 : 10}
									max={k === "body" ? 24 : 42}
									value={o[k]}
									onChange={(e) => set({ ...o, [k]: +e.target.value })}
								/>
							</label>
						))}
						<div>
							Heading color
							<div className="mt-2 flex flex-wrap gap-2">
								{palette.map((color, i) => (
									<button
										key={i}
										aria-label={"Color " + (i + 1)}
										style={{ background: color }}
										className={"size-5 rounded-full border " + (i === o.color ? "ring-2 ring-ring" : "")}
										onClick={() => set({ ...o, color: i })}
									/>
								))}
							</div>
						</div>
						<label>
							<input type="checkbox" checked={o.darken} onChange={(e) => set({ ...o, darken: e.target.checked })} />{" "}
							Darken heading colors
						</label>
						{o.labels.length > 0 && <h3>Heading text</h3>}
						{o.labels.map((label, i) => (
							<Input
								key={i}
								value={label}
								onChange={(e) => set({ ...o, labels: o.labels.map((v, j) => (i === j ? e.target.value : v)) })}
							/>
						))}
						<p className="text-xs text-muted-foreground">Changes apply only to this PDF.</p>
					</section>
					<div className="flex-1 overflow-auto bg-muted p-4">
						{pages.map((url, i) => (
							<img
								alt={"Page " + (i + 1)}
								key={i}
								className={"mx-auto mb-4 shadow-md " + (fit ? "w-full" : "max-h-[calc(88vh-160px)]")}
								src={url}
							/>
						))}
					</div>
				</div>
				<footer className="flex items-center justify-end gap-2 border-t p-3">
					{issue}
					<Button variant="ghost" onClick={close}>
						Cancel
					</Button>
					<Button disabled={!pages.length} onClick={() => void save()}>
						Export PDF…
					</Button>
				</footer>
			</div>
		</dialog>,
		document.body,
	);
}
