import type { JSONContent } from "@tiptap/core";
import type { SourceFolder } from "./source-organization.ts";

export interface Sheet {
	id: string;
	title: string;
	columns: [JSONContent, JSONContent];
	color: number;
	revision: number;
	session?: string;
	importedFrom?: string;
}
export interface Entry extends Sheet {
	parent: string | null;
	follow?: boolean;
	position?: number;
}
export interface Library {
	notes: Entry[];
	folders: SourceFolder[];
	legacy: string[];
	sessions: Record<string, string | null>;
}
export const palette = [
	"#eeeeee",
	"#ff9393",
	"#ffb384",
	"#ffdc80",
	"#d3ed88",
	"#92e69f",
	"#74e5bf",
	"#77e4ed",
	"#84caff",
	"#99adff",
	"#c0a2ff",
	"#e29bf5",
	"#ff9fcc",
];
export const inks = [
	"#18202b",
	"#a72d34",
	"#944310",
	"#795600",
	"#4a6000",
	"#186330",
	"#00604b",
	"#006273",
	"#005f98",
	"#374cad",
	"#6335a6",
	"#86278c",
	"#a0215b",
];
export const tints = ["#90959e", "#ff6565", "#ff8947", "#ffd542", "#45c979", "#399bff", "#ab79ff", "#ff8abd"];
export const blank = (): JSONContent => ({ type: "doc", content: [{ type: "paragraph" }] });
export function markdown(text: string): JSONContent {
	return { type: "markdownBlock", attrs: { source: text } };
}
export function textOf(node: JSONContent): string {
	return (
		node.text ??
		node.attrs?.source ??
		node.content?.map(textOf).join(node.type === "paragraph" || node.type === "heading" ? "" : "\n") ??
		""
	);
}
export function validateDoc(node: JSONContent, depth = 0): void {
	if (
		depth > 80 ||
		!node ||
		typeof node.type !== "string" ||
		(!depth && node.type !== "doc") ||
		![
			"doc",
			"text",
			"paragraph",
			"heading",
			"hardBreak",
			"horizontalRule",
			"codeBlock",
			"blockquote",
			"bulletList",
			"orderedList",
			"listItem",
			"table",
			"tableCell",
			"tableHeader",
			"tableRow",
			"markdownBlock",
			"image",
		].includes(node.type) ||
		(node.attrs != null && (typeof node.attrs !== "object" || Array.isArray(node.attrs))) ||
		(node.marks !== undefined &&
			(!Array.isArray(node.marks) ||
				node.marks.some((m) => !m || !["bold", "code", "italic", "strike", "underline", "link"].includes(m.type)))) ||
		(node.content !== undefined && !Array.isArray(node.content)) ||
		(node.type === "text" && typeof node.text !== "string") ||
		(node.type === "markdownBlock" && typeof node.attrs?.source !== "string") ||
		(node.type === "image" && !/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(node.attrs?.src))
	)
		throw Error("Invalid note content. Use local PNG, JPEG, GIF or WebP images.");
	node.content?.forEach((child) => validateDoc(child, depth + 1));
}
export function compareNotes(a: Entry, b: Entry) {
	return (
		(a.position ?? Infinity) - (b.position ?? Infinity) || a.title.localeCompare(b.title, undefined, { numeric: true })
	);
}
