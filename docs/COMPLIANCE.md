# Obsidian review checklist

Reviewed against the official developer documentation on 2026-12-17. This is a source review and local test record. Community review and real-app testing are still pending.

## Manifest and submission rules

Sources include the [manifest reference](https://docs.obsidian.md/Reference/Manifest) and [submission requirements for plugins](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins).

| Requirement | Implementation or remaining check |
| --- | --- |
| Required manifest fields and types | Root `manifest.json` includes name, ID, version, minimum app version, author, description and a boolean desktop flag. The owner must replace the author placeholder before publication. |
| Identifier syntax and folder match | `brain-timelapse` contains lowercase Latin letters and a hyphen, omits the product name and has no plugin suffix. The installer and fixtures use that directory name. |
| Short descriptive name | Brain timelapse uses English, Basic Latin and sentence case. It contains no restricted product terms, core feature name on its own, prohibited language, special characters or emoji. Check name and ID availability at submission. |
| Semantic version | `0.1.0` uses three numeric components. Root `versions.json` maps it to `1.5.0`. |
| Minimum version | The requested floor is 1.5.0. The plugin uses imperative settings and standard view, vault and metadata APIs. Test on that release and a current desktop release before publishing. |
| Author, support and funding links | No donations, funding field, promotional links or optional author URL. Replace `<AUTHOR>` in the manifest and license, then rebuild. |
| Short description | Starts with an action, stays below 250 characters, uses sentence case, ends with a period and omits boilerplate, emoji and unusual punctuation. |
| Desktop-only APIs | `isDesktopOnly` is true. Runtime dependencies are Obsidian and the desktop browser APIs. Node file operations are confined to development scripts and tests. |
| Command IDs | `open-graph-timelapse` and `recompute-layout` leave the plugin prefix to the host. |
| Remove starter code | No sample plugin code, placeholder classes or test vault content in the release. |

## Plugin guidelines

Source: [Plugin guidelines](https://docs.obsidian.md/plugins/releasing/guidelines). File references refer to the unbundled source in `src/`.

| Requirement | Implementation |
| --- | --- |
| Access the provided app instance | `plugin.js` uses the plugin or view's `this.app` and passes it explicitly to graph helpers. |
| Avoid unnecessary logging | The runtime only logs an error if graph construction fails. Build and test reporting is separate. |
| Organize code and use meaningful names | Separate graph, layout, renderer, shaders, player and plugin files. Classes describe the plugin, view and settings tab. |
| Mobile compatibility and regex lookbehind | Desktop-only manifest, no regex lookbehind. No mobile compatibility claim. |
| Settings headings | General controls come first without a title. Notes and Group colors use `Setting.setHeading()` without redundant words or HTML heading tags. |
| UI capitalization | English and Ukrainian labels and commands use sentence case. CSS gives the month and legend heading visual emphasis. User folder and tag spellings are preserved. |
| Safe DOM | DOM nodes, `textContent`, Obsidian settings and `replaceChildren()` handle titles, labels and cleanup. No HTML string injection. Dynamic colors are six-digit hex values. Worker source contains only the static solver function. Data is passed via structured cloning. |
| Resource ownership | `registerEvent`, `registerView`, `addCommand`, `addRibbonIcon` and `register` cover plugin lifetime. Close cancels frames, unsubscribes document listeners, disconnects observers, frees GL objects and releases the context. Pending work is canceled, workers terminate and Blob URLs are revoked on success, error or cancellation. |
| Preserve workspace leaves | No leaf detachment on unload. The host manages view restoration. |
| Command callbacks and shortcuts | Both commands work without an editor and use unconditional callbacks. No hotkeys or global keyboard handlers. |
| Workspace access | `getLeavesOfType`, `getLeaf`, `setViewState` and `revealLeaf` handle tabs without reading the active leaf. Only instantiated views pass the type check. The plugin keeps no persistent list of views. |
| Active edits, background writes and frontmatter writes | No editing, writing, formatting, renaming or deletion of vault content. No editor or frontmatter mutation API is needed. |
| Prefer vault APIs | `getMarkdownFiles`, metadata cache and `cachedRead` supply data. No adapter access. Only plugin preferences and coordinates are saved via `saveData`. |
| Avoid linear lookups by path | Graph creation enumerates the vault to build a path index. Opening a note uses `getAbstractFileByPath` and checks `TFile`. |
| Normalize paths | Exclusion strings and reconstructed cache paths use `normalizePath`. File paths from Obsidian are used directly. |
| Editor extensions | None are registered or reconfigured. |
| Theme-friendly styling | Scoped `bt-` classes and CSS variables in `styles.css`, host interface font and standard settings controls. Dark scene colors belong to the visualization. Dynamic CSS properties supply data-dependent colors, positions and bar sizes. |
| Modern JavaScript | CommonJS with `const`, `let` and async functions. The worker's message API is wrapped in a promise. |

## Developer policies and release process

See the [developer policies](https://docs.obsidian.md/community-directory/developer-policies) and [submission guide](https://docs.obsidian.md/plugins/releasing/submit-plugin).

| Requirement | Evidence or owner action |
| --- | --- |
| Inspectable source | Readable JavaScript and shaders, deterministic concatenation by `node scripts/build.mjs`, no obfuscation. |
| Advertising, telemetry, installs and updates | No ads, client or server analytics, self-installation, dependency installation or updater. Manual installation and optional BRAT use are user actions. |
| Disclosures | The README explains local data use and cache contents. No payment, account, outside-vault access, network service, remote asset, advertising, telemetry or closed source is involved in runtime operation. |
| License and attribution | MIT license and `THIRD_PARTY.md` included. The owner should verify rights to the supplied scene source and complete attribution before publication. |
| Trademarks and forks | Independent plugin in a new repository, with no claimed Obsidian affiliation. The source adapts the owner's scene, not another community plugin. No fork exception is being requested. |
| Repository prerequisites | Root README, manifest, license, source and release assets are present. Only synthetic screenshots are intended for public use. |
| Public release | Pending owner action. Publish the reviewed source, check the default branch manifest and create a GitHub release tagged exactly `0.1.0` without a v prefix. Attach the three files individually from `release/0.1.0/` and include release notes. |
| Directory review | Pending owner action. Sign in to the community directory, link the owning GitHub account, check name and ID uniqueness and submit the repository. Address scanner or reviewer feedback and publish incremented releases as needed. No upload or submission was performed here. |
