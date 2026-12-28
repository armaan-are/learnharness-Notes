<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/lh_banner_dark.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/lh_banner_light.png">
    <img src="docs/assets/lh_banner_light.png" alt="LearnHarness" width="640">
  </picture>
</p>

# LearnHarness Notes

This fork of [LearnHarness by Amos Blomqvist](https://github.com/amosblomqvist/learnharness) adds Functional Note’s two-column notebook to the same workspace as teaching and practice. Switch between **Learn** and **Take Notes** at the top of the sidebar. Both views use the same local notes and folders.

[Build the Mac app](#build-the-mac-app) · [Import existing notes](plugins/session-notes/README.md#import) · [Documentation](docs/README.md)

## Take Notes

Start with **New Group** to organize a course or **New Note** to write immediately. You can take notes without configuring an AI provider.

- Put lecture notes on the left and examples or questions on the right. Both columns scroll together.
- Type `/h` for a heading, `/b` for bold, `/list` for bullets, `/c` for code or `/t` for a table. Press Space or Enter to apply the command.
- Paste or drop images, drag to resize them, and search both columns. Drag notes between folders or into **Open Notes**.
- Choose **PDF** to preview US Letter pages. Adjust paper color, headings and text size for the export without changing the note.

### Write alongside a lesson

Enable **Settings → Core plugins → Session Notes**. Open a saved teaching or practice session and press **⌘⇧N** on Mac or **Ctrl+Shift+N** elsewhere. Select tutor text and choose **Add to Notes (session)** to append it to that session’s note. Switch to **Take Notes** to expand the editor.

Session notes follow their session’s folder until you move them independently. Deleting a session keeps its note. Notes stay local to the current library. Adding material to the knowledge graph is a separate action.

## Build the Mac app

On Apple Silicon, install Node 26 and Xcode with the macOS SDK. Run these commands from a terminal.

```sh
git clone https://github.com/armaan-are/learnharness-Notes.git
cd learnharness-Notes
npm ci
npm run plugins:setup
npm run desktop:mac:local
open dist/mac-arm64/LearnHarness.app
```

The local build is ad hoc signed and runs without a separate development server. It skips Apple notarization and automatic upstream updates. Rebuild after pulling changes. The desktop app uses `~/Library/Application Support/LearnHarness/`, separate from the browser development server. If you already use the upstream desktop app, back up that folder before trying the fork.

See the [notebook guide](plugins/session-notes/README.md) for the macOS Swift converter, Markdown import, shortcuts and recovery instructions.

## Learn

LearnHarness uses AI agents to plan and teach lessons from your current understanding to your goal. It builds a detailed picture of what you understand and how you reason. That picture is updated as you learn.

Instead of just giving you an explanation, it uses your answers and thinking to decide what you need next. Teaching builds understanding one reasoning step at a time. Practice makes it usable. A persistent knowledge graph carries it across sessions.

![LearnHarness teaching session](docs/assets/teaching-session.png)

## How it works

1. **Measure.** Before teaching, the agent finds where your understanding ends on each part the lesson depends on. Your answers, confidence, and thinking show it where to start.
2. **Plan.** It works out a dependency map from that starting point to your goal. You can see the plan, and the lesson adapts when your understanding turns out different.
3. **Teach.** Each step builds on something you already understand. You predict, get an explanation, and check your understanding. Confusions are repaired before anything is built on them. The aim is for the goal to feel obviously true, not merely familiar.
4. **Practice.** Separate sessions pose varied problems that require the right knowledge to come to mind without being named first. Problems and hints adapt to your reasoning.

**Think out loud.** The thinking fields let you explain your reasoning, uncertainties, and reactions in your own words. This is how the agent gets a detailed picture rather than just a record of right and wrong answers. You can type or use dictation.

**Bring your files.** In the desktop app, attach PDFs, photos, or any other file with the paperclip, or drag them in. The file stays where it is: the message carries its path, and the agent reads it from there.

The agent can also research questions in the background, create visual explanations, show your own images in the lesson and mark them up with arrows and labels (including figures it crops straight out of your PDFs, such as lecture slides), and build interactive demonstrations.

## Knowledge that carries forward

What you are taught accumulates as propositions and reasoning chains: individual claims and the premises that lead to them. The graph shows this structure, with links back to the source sessions. You can also import notes.

Future teaching sessions can read the graph instead of starting from scratch. Practice sessions can draw their material from it. It stores the ideas and their connections, not ratings of your ability.

![LearnHarness knowledge graph](docs/assets/knowledge-graph.png)

## Set up teaching and practice

Choose your models, then start a session with what you want to understand. You can use provider API keys, supported subscription connections in the desktop app, an installed [Claude Code CLI](docs/claude-code.md), or a [custom OpenAI-compatible endpoint](docs/custom-providers.md), including a local model server. Dictation supports cloud services, a custom transcription server, and on-device Parakeet with an explicitly downloaded speech model.

For optional web search, add a key under Settings → Providers → Search for Tavily, Brave, Exa, Firecrawl, hosted Ollama, or DeepSeek Search. DeepSeek Search sends queries to DeepSeek and uses your account balance. Adding a DeepSeek model key alone does not activate search.

See [Getting started](docs/getting-started.md) for model setup, dictation, files, and notes imports, and [context, caching, and costs](docs/compaction-accounting.md) for advanced cache preferences.

## Your keys, your data

- **Your keys and models.** No LearnHarness subscription or markup. Billing depends on your provider, CLI configuration, subscription, or local setup. The live cost meter estimates known API costs, not subscription, CLI, or custom-endpoint charges.
- **Local storage.** Your chats, graph, settings, and API keys live on your machine. Learning records are plain files you can inspect.
- **External services.** Models run through your configured providers. Model requests send the context needed for the task; web research and dictation also contact external services. Local storage does not mean offline processing.
- **Inspectable behavior.** System prompts are visible and editable. The app is open source under the AGPL-3.0 license.

## Development and support

```bash
npm ci
npm run plugins:setup
npm run dev        # http://localhost:3000
npm test           # fixtures and fake providers
```

See the [documentation index](docs/README.md) for all guides, [development](docs/development.md) for setup and checks, [architecture](docs/architecture.md) for the runtime, [keyboard shortcuts](docs/keyboard.md), [themes](docs/themes.md) for the theme file format, and [desktop builds and releases](docs/desktop-release.md).

For trusted local plugins, start with the [authoring guide and capability map](docs/plugin-authoring.md), or open **Settings → Community plugins → Download authoring skill** for the guide, examples and SDK in one ZIP. To publish a release ZIP for automatic Community catalog discovery, see [Get your plugin discovered](docs/plugin-authoring.md#get-your-plugin-discovered). Use [`examples/plugins/`](examples/plugins/) for small runnable templates, [`plugins/`](plugins/) for feature source projects, and the [host architecture](docs/plugin-architecture.md) for internals.

For changes specific to this fork, see [LearnHarness Notes](https://github.com/armaan-are/learnharness-Notes).

Security vulnerabilities: report privately as described in [SECURITY.md](SECURITY.md), not in public issues.

## License

[AGPL-3.0](LICENSE)

The app is free and open forever. If we ever charge for anything, it will be for convenience — managed keys, hosting — never for features you can run locally.
