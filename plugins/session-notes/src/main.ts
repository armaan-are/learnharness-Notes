import type { PluginFrontendContext, PluginSurfaceTarget } from "learnharness-plugin-api";
const sessions = ["teaching", "practice"] as const;
// Lucide notebook-pen (ISC; see THIRD-PARTY.md), matching the manifest icon.
const icon =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/></svg>';

export function activate(ctx: PluginFrontendContext): void {
	const mounts = new WeakMap<PluginSurfaceTarget, HTMLElement>();
	const notify = (detail: object) => window.dispatchEvent(new CustomEvent("lh:note-panel", { detail }));
	const panel = ctx.registerSidePanel({
		id: "notes",
		title: "Notes",
		mount(container, context) {
			if (context.surface !== "session") return;
			const { sessionId, signal, surfaceTarget } = context;
			mounts.set(surfaceTarget, container);
			notify({ container, session: sessionId, signal });
			return () => {
				mounts.delete(surfaceTarget);
			};
		},
	});
	ctx.registerAction({
		id: "open-notes",
		name: "Open Notes",
		icon,
		shortcut: { scope: { sessions }, defaultBinding: "mod+shift+n" },
		run(context) {
			if (context.surface !== "session") return;
			const target = context.surfaceTarget;
			panel.open(target);
			// The registered mount is deferred by the host. A restored/already
			// mounted panel is looked up by the same exact page target.
			queueMicrotask(() => mounts.get(target)?.querySelector<HTMLElement>('[contenteditable="true"]')?.focus());
		},
	});
	ctx.placeAction({
		id: "open-notes",
		actionId: "open-notes",
		location: "top-bar",
		sessions: [...sessions],
		iconOnly: true,
	});
	ctx.registerSelectionAction({
		id: "add-to-notes",
		name: "Add to Notes (session)",
		icon,
		otherPluginSessions: true,
		run(selection) {
			notify({ session: selection.sessionId, append: selection.markdown ?? selection.text });
		},
	});
}
