# Session Notes

**Take Notes** at the top of the sidebar opens the notebook. It works without any plugins. Enable **Settings → Core plugins → Session Notes** to edit the same documents next to saved teaching and practice sessions. Use **Open Notes** (Cmd/Ctrl+Shift+N) for the default session note. Select a different document from the panel menu or use **New note** for an independent document.

**Add to Notes (session)** appends selected tutor text to the default session note even when another document is visible. The selection is stored as Markdown. Click a rendered Markdown block to edit its source. Use the Markdown button to insert another block. Private notes are separate from the graph’s Extract files action.

## Writing

The two columns scroll together. In the narrow panel, switch between Left and Right. Type a command followed by Space or Enter.

| Command | Result |
|---|---|
| `/h` | Heading at the start of a line |
| `/b` | Toggle bold |
| `/list` | Bullet list. Tab and Shift+Tab change indentation |
| `/c` | Code block. Repeat the command or press Escape to leave |
| `/t` | Two-column table. Tab advances and adds rows. Enter exits |

Paste or drop a local image, or use the image button. Drag horizontally to resize. Click the image for presets, copy and removal. PDF export uses US Letter pages and applies its changes only to the exported copy. Each page embeds the preview as a raster image.

## Organization and recovery

The two modes share one local folder hierarchy. Top-level folders are groups. A session note follows its session until you move the note independently. Choose **Follow session folder** to reconnect placement. Deleting a session preserves its note. Closing an open note leaves it in the library.

The host stores each note and its images in a single JSON file under `<learning data>/notebook/`. Folder placements use the same local organization file as the session sidebar. The host rejects stale revisions, retains a local draft on a failed save and offers Retry, Copy draft and Load saved note. Dismissal recovery uses the browser session's storage and is limited by its quota. Deleted documents move to `notebook/Trash/`.

## Import

Open **Take Notes → Import notes** to copy old Session Notes Markdown files. Opening a linked session note also picks up its existing Markdown. Originals in `core-plugin-data/session-notes/` remain unchanged. New edits are saved to the shared notebook.

For a Functional Note library, quit the Swift app and run this from the LearnHarness checkout on macOS with Swift installed.

```sh
swift scripts/convert-functional-note.swift "$HOME/Library/Application Support/Functional Note" "$HOME/Downloads/Functional Note.json"
```

Select the new JSON bundle in **Import notes**. Review counts and any conversion errors before importing. Folder names alone never merge libraries. Reimporting the same IDs skips existing items. The bundle contains private text and embedded images. Keep it local.

Migration snapshots and document checksums live under `notebook/imports/<batch>/`. For an immediate rollback, close LearnHarness and back up its current learning data. Restore the batch’s `organization-before.json` as `graph/source-organization.json` only if no further organization changes were made. Preserve the documents listed in the manifest separately. The original Swift library and Markdown files remain available to their original readers.
