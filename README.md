# Brain timelapse

![Potential showing a synthetic vault with 1,500 notes in eight folders](docs/screenshots/potential.png)

Watch a vault grow from its earliest note to its current graph. This independent desktop plugin for Obsidian draws each Markdown note and its links as they appear. Choose from eight styles, scroll to zoom, or click a point to open the note in a new tab.

## Three new ways to watch links form

[![Normal Modes, Potential and Collapse at mid-growth and at the end of the same synthetic timeline](docs/styles/physics.jpg)](docs/styles/physics.jpg)

| Eight-second clip | What to watch | Mid-growth | Final |
| --- | --- | --- | --- |
| [**Normal Modes**](docs/motion/modes.mp4) | Each note adds a closed string to its group’s fold. A pulse makes two linked strings vibrate together. Hover the bright attachment point to find a note. | [29s](docs/styles/modes-mid.jpg) | [60s](docs/styles/modes-final.jpg) |
| [**Potential**](docs/motion/potential.mp4) (default) | Amber notes pull a blue grid into wells. New links trace the slope as the wells deepen and move. | [29s](docs/styles/potential-mid.jpg) | [60s](docs/styles/potential-final.jpg) |
| [**Collapse**](docs/motion/collapse.mp4) | New notes fall into violet halos. Links form filaments between groups, with gold at the densest cores. | [29s](docs/styles/collapse-mid.jpg) | [60s](docs/styles/collapse-final.jpg) |

The clips show seconds 34–42 of the synthetic vault with all overlays hidden. These styles use the same moving graph as Classic. Each uses its own palette to show vibration, depth or density. Select a group in the legend to isolate it or set a custom group color. The overlapping lines and halos make large patterns easier to see. Flat is useful for tracing individual connections. [See the performance measurements and hardware checklist](docs/NOTES.md#physics-styles).

## Watch a link pull two notes together

New notes fly out from a linked neighbour. When a link appears, its two endpoints pull toward each other and carry nearby notes along. Groups can drift together or separate. Drag the slider back to the same moment to see the same layout.

[![Flat graph and a close-up of two outlined notes moving together](docs/media/link-pull.jpg)](docs/motion/link-pull.mp4)

[Watch the eight-second close-up](docs/motion/link-pull.mp4). The left panel shows the whole graph. The fixed crop on the right follows one link as its endpoints move from 276 to 48 pixels apart in two seconds. All media here uses the same synthetic vault of 1,500 invented notes in an offline Chromium test host.

## Export a video

Select **Export video** in the graph toolbar or run **Export timelapse as video** from the command palette. [Watch the three-second sample](docs/export/sample.webm) made with the plugin.

![Export dialog with a preview of the synthetic vault and anonymized groups](docs/media/export.png)

1. Choose an inclusive date range and a length in seconds. By default the video covers the full timeline. Selecting a shorter period keeps the notes that already existed at the start. Busy months still get more time.
2. Choose 720p, 1080p or 4K at 30 or 60 fps. The 4K option requires sufficient graphics capacity. The current style is preselected. Use **Cinematic** to follow the growing graph or **Current view frozen** to hold the camera while the notes move. If you switch to a different camera type, the preview uses that style’s framing at the paused time.
3. Review the [preview frame](docs/media/export-preview.png). **Share-safe** hides group names and note titles by default. You can also hide the entire legend, counters, date and timeline independently. To remove all year labels, hide both the date and the timeline.
4. Select **Export video** to start. The progress bar shows the estimated time remaining. **Cancel** stops encoding. The default destination is a browser download. To save in the vault, explicitly check **Save into the vault** and choose a folder.

The plugin renders each frame locally with WebCodecs. It produces a silent H.264 MP4 when the desktop encoder supports it and otherwise tries VP9 WebM. Available formats depend on your Obsidian desktop installer and hardware. Long, high-resolution videos need more memory and can take longer than their playback time.

## Choose a style

**Potential** is the default for new vaults. Existing vaults keep their saved style, including Classic. Use the **Style** menu in the tab or **Settings → Brain timelapse**. Switching styles keeps the current time, playback state and highlighted group. All eight use the same timeline. Flat computes and saves its own 2D animation on first use. The other seven styles share a 3D layout. The choice is saved for the vault.

The [three physics styles](#three-new-ways-to-watch-links-form) appear alongside these five. Select a name below to watch seconds 24–32 of growth.

| Eight-second clip | Motion | Early | Mid-growth | Final |
| --- | --- | --- | --- | --- |
| [**Classic**](docs/motion/classic.mp4) | Softly floating points and a slow orbit | [8s](docs/styles/classic-1.png) | [30s](docs/styles/classic-2.png) | [60s](docs/styles/classic-3.png) |
| [**Flat**](docs/motion/flat.mp4) | Springy movement and a slight rebound in 2D | [8s](docs/styles/flat-v2-1.png) | [30s](docs/styles/flat-v2-2.png) | [60s](docs/styles/flat-v2-3.png) |
| [**Constellation**](docs/motion/constellation.mp4) | Slow drift and twinkling stars | [8s](docs/styles/constellation-1.png) | [30s](docs/styles/constellation-2.png) | [60s](docs/styles/constellation-3.png) |
| [**Ink**](docs/motion/ink.mp4) | Fine pen strokes draw each new connection | [8s](docs/styles/ink-1.png) | [30s](docs/styles/ink-2.png) | [60s](docs/styles/ink-3.png) |
| [**Wow**](docs/motion/wow.mp4) | Pulses run along new links and light up their endpoints | [8s](docs/styles/wow-1.png) | [30s](docs/styles/wow-2.png) | [60s](docs/styles/wow-3.png) |

[![Five graph styles at three moments in the same synthetic vault](docs/styles/sheet.jpg)](docs/styles/sheet.jpg)

In Flat, hover a note or a group in the legend to trace its links. New links briefly take on the arriving note’s color. As the graph grows, links fade so the groups stay readable. [See Flat in dark mode](docs/styles/flat-v2-dark.png).

## Install

Requires Obsidian desktop 1.5.0 or later. [Інструкція українською](docs/INSTALL-uk.md)

### Manual installation

1. Download the three files from a release or use the included [0.4.1 bundle](release/0.4.1/).
2. Create `<vault>/.obsidian/plugins/brain-timelapse/`. Copy `main.js`, `manifest.json`, and `styles.css` directly into it. If you use a custom configuration folder, substitute it for `.obsidian`.
3. Reload Obsidian. Under **Settings → Community plugins**, allow community plugins if needed and enable **Brain timelapse**.
4. Click the orbit icon in the ribbon or run **Open graph timelapse** from the command palette.

### BRAT

BRAT is a community plugin that installs and updates plugins straight from GitHub.

1. In Obsidian, open **Settings → Community plugins** and turn on community plugins if needed.
2. Select **Browse**, search for **BRAT** (by TfTHacker), then install and enable it.
3. Open **Settings → BRAT**, select **Add beta plugin** and paste `ferbiy/obsidian-brain-timelapse`. If asked for a version, choose the latest.
4. Check that **Brain timelapse** is enabled under **Community plugins**.

If you installed the plugin manually or with `git clone`, remove the old `.obsidian/plugins/brain-timelapse/` folder first. This also resets the plugin's settings and saved layout. Your notes are not affected.

To update, run BRAT's command for checking beta plugin updates, or enable automatic updates in its settings. BRAT handles downloads separately from the timelapse.

## Explore the graph

The first layout waits for Obsidian’s metadata and link index. A progress bar shows the animation being calculated. The tab opens paused on the completed graph. **Play** starts from the beginning. Drag the slider to pause at a point in history. Years with little activity pass quickly. Dense months get more time. In Flat, Constellation and Wow, bars above the slider show monthly activity, including the number of connections of notes born that month.

- Hover a point to see the note title. Click to open it. In Flat and Ink, drag to pan and use **Center** to fit the graph again.
- In the six orbiting styles, drag to rotate. Right-drag or hold **Shift** and drag to pan. Scroll or pinch over a note to zoom in. Scroll back to see the whole graph.
- Moving the camera or clicking **Cinematic** holds the view through playback, replay and vault edits. **Reset view** restores the automatic camera.
- Open **View panels** (•••) in the upper right to hide the toolbar or the year and counts. The button stays visible so you can bring either panel back.
- Select a group in the legend to highlight it and its links. Select it again to clear the highlight. Group totals cover the whole vault. The top counters follow playback. Scroll inside a long list or select its heading to collapse it.
- Use the quality menu for this tab. **Auto** starts large graphs in low quality and reduces detail if playback slows. Flat and Ink use Canvas 2D. The six orbiting styles use WebGL2, fall back to simpler Canvas 2D rendering when needed and switch back when the WebGL context returns.
- Visible graphs update during playback. Hidden tabs pause and catch up when shown. After an edit the plugin reuses matching keyframes and rebuilds the timeline from the first changed frame. **Recompute layout** rebuilds the active layout from scratch, useful after big changes to folders or links.

In Potential you can turn a full 360°. See the same graph [from a distance](docs/screenshots/potential-far.jpg), [up close](docs/screenshots/potential-close.jpg), [from above](docs/screenshots/potential-top.jpg), [from the side](docs/screenshots/potential-low.jpg) and [from behind](docs/screenshots/potential-behind.jpg).

## How dates and links work

The timeline reconstructs growth from today's notes and resolved links. It cannot recover deleted files, past edits, or the day a link was written. For playback, a link appears 1.25 seconds after its newer note enters on the default 60-second timeline. This short delay makes the pull visible and scales with the playback duration. Repeated links, opposite directions, links to attachments, unresolved targets and self-links do not add extra edges.

Only valid calendar days from 2000-01-01 through today count. The first matching source wins.

1. Frontmatter properties, in the order `date, created, date_created, dates, published`. Lists use the first valid entry.
2. The first date in the folder path or filename. Recognized forms include `YYYY-MM-DD`, `YYYYMMDD` and `YYYY_MM_DD`.
3. The earliest matching day in the body, which might describe another event.
4. File creation time, which can change during copying or sync. If that is outside the range, the view uses today.

Hollow points mark the two approximate sources. Exact here means the plugin found an explicit date in the properties or path.

## Settings

In **Settings → Brain timelapse**, **Show toolbar** and **Show year and counts** control the graph tab. The command palette also offers **Toggle toolbar** and **Toggle year and counts**. The plugin remembers both choices for the vault. Hiding the year gives long folder lists more space. Video exports have separate controls for dates, counters and the legend.

Open **Graph appearance** in the tab toolbar or go to **Settings → Brain timelapse**. All eight styles and video exports use the same three sliders. Each runs from 0.5× to 2.0× in steps of 0.1×. **Reset to defaults** in the toolbar restores all three to 1.0×.

- **Group spacing** moves clusters closer together or farther apart.
- **Node size** changes the dots and the room each note needs in the layout.
- **Link thickness** changes line width immediately.

After you adjust spacing or size, the graph shows progress while it recalculates motion. You can keep watching or stay paused at the same time.

Open **Settings → Brain timelapse** to change the language (English by default, Ukrainian or automatic from the app language), duration (60 seconds by default, 1–3,600 seconds), quality, date properties, excluded folders and group colors. Separate properties and exclusions with commas. Folder names match at any depth, ignoring case. Paths with slashes are relative to the vault root. The defaults exclude `_templates` and `templates`.

Groups use top-level folders, with root files in `(root)`. Switch to the first tag reported by Obsidian to group by tag, with a separate group for untagged files. Changing the grouping resets the layout. Moving a note to another group recalculates its position. In 3D, second-level folders influence depth. A group with at least 15% of the notes and fewer than 0.3 distinct incident links per note uses an outer ring in the force layout. The physics styles project these notes as smaller, scattered marks. An internal link counts once for this calculation.

## Privacy

The graph and its animation are read-only. Exports contain only the graph and selected overlays. No hover tooltips, open notes or desktop windows are captured. Group names become numbered labels with the same colors by default. Clearing **Hide note titles** shows the newest note’s title. Even with names hidden, dates, counts and graph structure can reveal information. Check the preview before sharing.

By default, the plugin passes the finished video to your desktop’s download handler. The app or system determines whether you see a save dialog. The only optional vault write outside plugin data is a new, timestamped video file, created only after you select a vault folder and start export. Existing files are never overwritten. The destination resets each time you open the dialog.

Processing stays local. The plugin makes no network requests and has no telemetry, ads, accounts, payment, remote assets, audio or self-updater. It reads Markdown files and metadata through Obsidian and never edits notes. It saves settings and positions keyed by vault-relative file paths in its own plugin data. Each position includes the group name (folder or tag) and whether it belongs to the outer ring. Flat also saves each point’s radius. Both layouts store compressed motion keyframes and hashes of the inputs used to build them. **Paths can contain note titles.** Treat that data as private when syncing or sharing configuration. Note bodies and link lists are never saved in the cache. To clear all saved settings and positions, disable the plugin and remove only its `data.json`.

## Development

The checked-in plugin works without a build. To regenerate it from `src/`, use a recent Node.js version (tested with Node 22). No package installation is needed for the build or Node tests.

```sh
node scripts/build.mjs
node --check main.js
node scripts/make-test-vault.mjs
node tests/smoke.cjs
node tests/motion.cjs
```

The build also writes the three release assets to `release/0.4.1/`. The generator creates disposable `test-vault`, `test-vault-tiny` and `test-vault-empty` folders with the plugin enabled. Rerunning overwrites generated examples and their plugin configuration. Keep personal notes out of those folders.

With an existing Playwright installation and its Chromium browser, run the offline tests below. The browser test refreshes the Potential screenshot above. The panel test measures the legend in English and Ukrainian across all eight styles. The style comparison rebuilds the stills and labelled sheets in `docs/styles/`. Pass `--no-media` to the browser, style or export test to keep the current examples. Use `node tests/styles.cjs --flat` to refresh only the new Flat images and the before/after sheet. The original `flat-1.png` through `flat-3.png` are the fixed baseline. The motion check compares screenshots after seeking and measures projected overlaps and movement. The physics check tests seeking, interaction, fallback and WebGL throughput. The documentation renderer uses local FFmpeg for eight style clips, the link close-up and the [Classic GIF](docs/media/hero.gif). Use `ONLY_STYLE=collapse` to refresh a single physics clip and its stills, then `ONLY_STYLE=sheet` to refresh the comparison. The export tests use `ffprobe` to verify the plugin’s video and exercise the MP4 muxer with a synthetic H.264 keyframe. The plugin itself uses neither tool. Set `TEST_4K=1` for the optional 4K download check on supported devices.

```sh
export PLAYWRIGHT_PATH=/path/to/node_modules/playwright
node tests/browser.cjs
node tests/camera.cjs  # Add --stills to refresh the five Potential views.
node tests/panels.cjs
node tests/styles.cjs
node tests/motion-browser.cjs
node tests/spacing.cjs
node tests/physics.cjs
node tests/render-motion.cjs
node tests/mux.cjs
node tests/export.cjs
```

See the [desktop checklist](docs/TEST-IN-OBSIDIAN.md), [test notes](docs/NOTES.md), [compliance review](docs/COMPLIANCE.md) and [third-party inventory](THIRD_PARTY.md).

Released under the [MIT License](LICENSE).
