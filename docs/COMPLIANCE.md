# Obsidian review checklist

Reviewed against the official developer documentation on 2026-12-17. This is a source review and local test record. Community review and real-app testing are still pending.

## Manifest and submission rules

Sources include the [manifest reference](https://docs.obsidian.md/Reference/Manifest) and [submission requirements for plugins](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins).

| Requirement | Implementation or remaining check |
| --- | --- |
| Required manifest fields and types | Root `manifest.json` includes name, ID, version, minimum app version, author, description and a boolean desktop flag. |
| Identifier syntax and folder match | `brain-timelapse` contains lowercase Latin letters and a hyphen, omits the product name and has no plugin suffix. The installer and fixtures use that directory name. |
| Short descriptive name | Brain timelapse uses English, Basic Latin and sentence case. It contains no restricted product terms, core feature name on its own, prohibited language, special characters or emoji. Check name and ID availability at submission. |
| Semantic version | `0.1.0` uses three numeric components. Root `versions.json` maps it to `1.5.0`. |
| Minimum version | The requested floor is 1.5.0. The plugin uses imperative settings and standard view, vault and metadata APIs. Test on that release and a current desktop release before publishing. |
| Author, support and funding links | The manifest identifies the author and links to the author’s GitHub profile. No donations or funding field. |
| Short description | Starts with an action, stays below 250 characters, uses sentence case, ends with a period and omits boilerplate, emoji and unusual punctuation. |
| Desktop-only APIs | `isDesktopOnly` is true. Runtime dependencies are Obsidian and the desktop browser APIs. Node file operations are confined to development scripts and tests. |
| Command IDs | `open-graph-timelapse`, `export-timelapse-as-video` and `recompute-layout` leave the plugin prefix to the host. |
| Remove starter code | No sample plugin code, placeholder classes or test vault content in the release. |

## Plugin guidelines

See the [plugin guidelines](https://docs.obsidian.md/plugins/releasing/guidelines) and [lifecycle guide](https://docs.obsidian.md/plugins/guides/lifecycle-management). File references refer to the unbundled source in `src/`.

| Requirement | Implementation |
| --- | --- |
| Access the provided app instance | `plugin.js` uses the plugin or view's `this.app` and passes it explicitly to graph helpers. |
| Avoid unnecessary logging | The runtime only logs an error if graph construction fails. Build and test reporting is separate. |
| Organize code and use meaningful names | Separate graph, layout, renderer, shaders, player and plugin files. Classes describe the plugin, view and settings tab. |
| Mobile compatibility and regex lookbehind | Desktop-only manifest, no regex lookbehind. No mobile compatibility claim. |
| Settings headings | General controls come first without a title. Notes and Group colors use `Setting.setHeading()` without redundant words or HTML heading tags. |
| UI capitalization | English and Ukrainian labels and commands use sentence case. CSS gives the month and legend heading visual emphasis. User folder and tag spellings are preserved. |
| Safe DOM | The view prefers Obsidian’s `createEl`, `createDiv` and `empty` helpers with standard DOM fallbacks. Note titles and user labels use `textContent`. No HTML string injection. Dynamic colors are six-digit hex values. Worker source contains only static layout functions and a message handler. Data is passed via structured cloning. |
| Resource ownership | `registerEvent`, `registerView`, `addCommand`, `addRibbonIcon` and `register` cover plugin lifetime. Close cancels frames, removes visibility and context listeners, disconnects observers and releases GPU resources. Worker cleanup terminates the worker and revokes its Blob URL on success, failure and cancellation. The main-thread fallback yields between chunks and respects cancellation. Unload clears rebuild and color timers. |
| Preserve workspace leaves | No leaf detachment on unload. A retained tab stops its player and observers. On re-enable the plugin initializes retained views and leaves deferred views under host control. |
| Command callbacks and shortcuts | All three commands work without an editor and use unconditional callbacks. No hotkeys or global keyboard handlers. |
| Workspace access | `getLeavesOfType`, `getLeaf`, `setViewState` and `revealLeaf` handle tabs without reading the active leaf. Only mounted timelapse views owned by this plugin instance are updated. The plugin keeps no persistent list of views. |
| Active edits, background writes and frontmatter writes | No note editing, formatting, renaming or deletion. Export defaults to an `a.download` Blob link handled by the desktop. Only an explicit vault destination and chosen folder permit `vault.createBinary` to create one new timestamped video. No existing file is replaced. This destination is never persisted. |
| Video export | An isolated canvas renders a snapshot with WebCodecs and local MIT muxers. Neither screen capture, network calls, Electron remote access nor external processes are used. Group names and note titles start hidden. The same overlay code supplies the preview and video. Cancel and modal closure abort rendering and release the encoder. Download URLs expire after 60 seconds. |
| Prefer vault APIs | `getMarkdownFiles`, metadata cache and `cachedRead` supply data. No adapter access. Only plugin preferences, positions and compressed keyframes are saved via `saveData`. |
| Avoid linear lookups by path | Graph creation enumerates the vault to build a path index. Opening a note uses `getAbstractFileByPath` and checks `TFile`. |
| Normalize paths | Exclusion strings and reconstructed cache paths use `normalizePath`. File paths from Obsidian are used directly. |
| Editor extensions | None are registered or reconfigured. |
| Theme-friendly styling | Scoped `bt-` selectors use host CSS variables for controls, with standalone fallbacks. Flat reads the theme background, graph node and graph line colors. Ink follows the light or dark theme. Text drawn over a dark sky or paper uses matching contrast colors. Changes to host styles refresh the 2D palette and legend. Only system and host fonts are used. |
| Language and host versions | Automatic language detection prefers the optional Obsidian `getLanguage()` API. Older hosts use Obsidian’s Moment locale, the stored language preference, then English. There is no bundled copy of Moment. |
| Startup and live updates | The first visible view checks for completed metadata or waits for `resolved`. The plugin listens for metadata `changed` and avoids duplicate Markdown modification events. Hidden views defer vault work. Ordinary data changes reuse the player and its rendering context. Color changes are debounced and update the palette in place. Switching styles reuses the indexed graph and playback time. Flat has a separate 2D cache. Both layouts run in a worker with progress and a chunked fallback. |
| Local persistence | Each position carries its group and ring flag. Keyframes hold base64-encoded 16-bit coordinates, a scale and a rolling hash of layout inputs. The first changed key invalidates the rest of the sequence. Moving or retagging a note invalidates stale coordinates. Rename and deletion callbacks save only when keys change. |
| Graphics recovery | A temporary Canvas 2D layer displays the graph during context loss. The original canvas receives `webglcontextrestored` and rebuilds GPU resources. |
| Modern JavaScript | CommonJS with `const`, `let` and async functions. The worker's message API is wrapped in a promise. |

## Developer policies and release process

See the [developer policies](https://docs.obsidian.md/community-directory/developer-policies) and [submission guide](https://docs.obsidian.md/plugins/releasing/submit-plugin).

| Requirement | Evidence or owner action |
| --- | --- |
| Inspectable source | Readable JavaScript and shaders, deterministic concatenation by `node scripts/build.mjs`, no obfuscation. |
| Advertising, telemetry, installs and updates | No ads, client or server analytics, self-installation, dependency installation or updater. Manual installation and optional BRAT use are user actions. |
| Disclosures | The README explains local data use and cache contents. The user can download a video through the host without granting the plugin filesystem access. No payment, account, network service, remote asset, advertising, telemetry or closed source is involved in runtime operation. |
| License and attribution | MIT license and `THIRD_PARTY.md` included. The owner should verify rights to the supplied scene source before publication. |
| Trademarks and forks | Independent plugin in a new repository, with no claimed Obsidian affiliation. The source adapts the owner's scene, not another community plugin. No fork exception is being requested. |
| Repository prerequisites | Root README, manifest, license, source and release assets are present. Only synthetic screenshots are intended for public use. |
| Public release | The repository includes a release workflow. The local bundle is under `release/0.1.0/`. Test the desktop download and codec choices before publishing the export feature. |
| Directory review | Pending owner action. Sign in to the community directory, link the owning GitHub account, check name and ID uniqueness and submit the repository. Address scanner or reviewer feedback and publish incremented releases as needed. No upload or submission was performed here. |
