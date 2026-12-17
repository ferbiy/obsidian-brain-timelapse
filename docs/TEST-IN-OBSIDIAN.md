# Desktop acceptance checklist

Run on Obsidian desktop 1.5.0 and a current version. Record the app and installer versions, OS, GPU, quality and any console errors. Start with disposable vaults. Keep screenshots and logs from personal vaults private.

## Setup

1. From the repository root run `node scripts/build.mjs` and `node scripts/make-test-vault.mjs`. The generator prepares three independent folders. Each contains the release files and an enabled community-plugin entry.
2. Open each folder as a vault. Allow community plugins if required. Open the graph during initial indexing and confirm that the first layout waits for file caches and link resolution. Then enable the plugin in a vault that has already indexed and confirm that it opens without requiring an edit. Test offline, with other community plugins disabled.
3. Check both the orbit ribbon action and **Open graph timelapse**. Repeating the command should reveal the same tab. No hotkeys should be added.

## Vault checks

- **test-vault-empty** should show a useful empty state and no errors. Create a Markdown note, wait for the refreshed graph, then delete it and check that the empty state returns.
- **test-vault-tiny** should end at five notes and four links. Check play, pause, replay, seek in both directions, wheel zoom, drag, reset, hover, and opening a note in another tab. A drag must not open a file.
- **test-vault** should show eight folders, 1,500 notes and 3,069 unique links once indexed. Check the daily log's 360 points on the outer ring. Inspect any count mismatch using Obsidian's resolved links, including Markdown links. Early years should pass quickly and the last two years should occupy most of playback.
- Try a small split pane, a detached window, dark and light themes, and a high-DPI screen. Check legend scrolling, collapsing, group highlighting and readable controls. The label of a note with markup-like punctuation must remain plain text.

## Styles

1. With fresh settings, expect [Potential](screenshots/potential.png). An upgrade should keep any saved style, including Classic. Pause halfway and select a group. Use the tab menu to switch through Classic, Flat, Constellation, Ink, Wow, Normal Modes and Collapse. Check that the date, counters, time and group selection stay the same. Compare with the [synthetic examples](styles/sheet.jpg).
2. Try play, pause, slider, legend, hover and opening a note in each style. Pan and center Flat and Ink. Rotate and reset the six orbiting views. Scroll to zoom in all eight.
3. Switch light and dark themes while paused. Check Flat against the theme background and graph colors, and Ink for dark strokes on light paper or pale strokes on dark paper. Check that a custom group color stays selected in every style.
4. Change **Style** in plugin settings while playing. Check that playback continues, the tab selector updates and reopening the vault remembers the choice.
5. In Flat, check for compact groups, springy arrivals and a sparse outer ring. Check that the diagram fits beside the legend and above the controls after centering and resizing. Hover a note, then a group in the legend. Related links should stand out and unrelated notes should dim. Move away to restore the previous selection. Check that new links briefly brighten and fade.
6. In each style, check that the camera follows growing groups and links tug on existing notes. Pause at 26 seconds, jump forward and backward, then return to 26 seconds without changing the camera. The positions should match. Watch the [link close-up](motion/link-pull.mp4) for a comparison. Expect groups to move together as links form. Check that the core fills the pane and dots stay distinct. Compare Classic’s float, Constellation’s twinkle, Ink’s drawn strokes and Wow’s pulses.
7. Switch between Classic and Flat after adding a linked note. Verify that both `positions` and `flatPositions` in plugin data catch up on use, that a rename or deletion affects both, and that reopening Flat reuses its positions.

## Camera

1. In Potential, use a mouse wheel and a trackpad pinch over a well. Zoom in close, then pull back until the whole grid fades into the background. Turn a full circle and tilt from a low side view to overhead. Compare the [five reference views](../README.md#explore-the-graph).
2. Pan with right-drag and Shift-drag. Check for unwanted context menus or files opening. Hover and click a note at each zoom extreme and check that its title matches the file that opens.
3. Replay from the end and edit a synthetic note during playback. The camera should hold while the graph moves. Compare **Current view frozen** with the tab, allowing for the video's 16∶9 frame. Select **Reset view** to resume automatic framing. Repeat in the other orbiting styles.

## View panels

1. Open **View panels** (•••) with Enter. Tab to **Show toolbar** and press Space. The button should stay available. Use it to hide the year and counts too. Reopen the vault and check that both choices persist.
2. Restore each panel separately from the settings tab and try **Toggle toolbar** and **Toggle year and counts** in the command palette. Verify playback and selection stay unchanged. Hiding the year should give long lists more space. Verify that export still offers its own date and counter choices.
3. Try English and Ukrainian in short and narrow panes. Expand the legend, scroll to the last folder and hover a truncated name to see it in full. Check for clear gaps above and below the list, including while resizing.

## Graph appearance

1. Pause halfway and select a group. Open **Graph appearance** in the toolbar. Drag **Group spacing** from 0.5× to 2.0×. Expect one progress indicator after dragging stops, wider gaps and the same time and selection.
2. Play the animation and change **Node size** in settings. Check that the motion recalculates and playback continues. Switch to Flat and a physics style. Verify both use the new values.
3. Pause and move **Link thickness**. Check that links change immediately, dots stay put and no progress indicator appears. Check the export preview, then reopen the vault to verify persistence.
4. In a narrow pane, use **Reset to defaults** to restore 1.0× on all three sliders. Press Escape to close the panel.

## Physics styles and real GPU performance

1. Compare [mid-growth and final frames](styles/physics.jpg) on the generated vault. In Normal Modes, follow a bright attachment as the connected strings quiver together. In Potential, check that amber points stay on the grid and new links climb the slope. In Collapse, look for a bright front moving along a filament and new halos contracting. The shapes can overlap. Click the attachment or core to open its note.
2. Select a group and change its color. Switch from folders to tags, rename a note and add a link between groups. Confirm that selection, hover and the updated scene still agree. Check Ukrainian labels and try a small split pane.
3. Use disposable graphs of 2,000 notes with 4,000 links and 10,000 notes with 20,000 links. For the browser benchmark’s connectivity, put note number i in group i modulo 8, with links to i + 8 and i + 29 modulo the note count. Give all notes the same date. Use a plugged-in laptop with hardware acceleration, record the GPU, OS, desktop installer, viewport and device pixel ratio, and confirm the WebGL renderer is hardware-backed.
4. Use a 1440 × 900 pane at 1×. Warm up one playback. Choose **High** explicitly for 2,000 notes and **Low** for 10,000. Record the last 15 seconds of playback three times in the developer tools Performance panel. Report median FPS, 95th-percentile frame time and stalls by style. Target 60 fps at 2,000 notes and responsive scrubbing and orbit at 10,000. Check Auto separately for quality reduction.
5. Seek backward, resize, detach the tab, switch themes, then close and reopen the graph. Look for clipped controls, stuck or missing particles and growing GPU memory after repeated switches. Try a machine with WebGL disabled to check the simplified point-and-link view.
6. In each new style export a short 720p Share-safe video and a 1080p frozen view after orbiting. Compare the preview against the downloaded video. Check anonymized names and hidden titles, then hide every overlay and check for stray text. Repeat at 4K if supported.

## Video export

1. Open **Export timelapse as video** with the graph closed, then try **Export video** from the toolbar. Check the default full range, paused view, current style and anonymized preview. Try Ukrainian, a narrow window and a detached tab.
2. Set an inclusive range and three seconds. Compare a moving cinematic camera with a frozen view after orbiting or panning. Check both Flat and an orbiting style. Select a different export style and confirm the graph tab keeps its original style.
3. Show synthetic names and titles, then apply **Share-safe**. Check the video for numbered groups in the same colors and no titles or tooltips. Hide each remaining overlay independently. Hide both date and axis to suppress all year labels.
4. Export 720p and 1080p at 30 and 60 fps. Try 4K where offered. Record the encoder, desktop version, playback duration, frame count and whether a download prompt appeared. Play and seek in the result. Check that the default download leaves the vault unchanged.
5. Cancel a long export, close the modal during another and unload the plugin during a third. Expect no partial file. On a disposable vault, explicitly choose a folder, export and verify one new video with unchanged Markdown hashes. Reopen the modal and check that downloads are the default again.

## Live changes and dates

1. In the tiny vault create a root file named `2020_02_29 trial.md` with `date: 2018-03-04` in YAML, `2003-01-02` in its body and a link to an existing note. It should appear in March 2018 as a solid point near its neighbour. Remove the property to see February 2020.
2. Rename it to remove the date. Add a later and an earlier valid day to the body, plus an impossible day and a future date. The earliest valid body day should win and the point should be hollow. Remove all body dates to exercise the creation-time fallback.
3. Try a custom property followed by a list in `dates`, a compact date in a parent folder, a root file, nested templates, Unicode names and duplicate basenames. Check property priority, exclusions and exact-path opening.
4. Add repeated links, a reverse link, a self-link and a link to an image. Only the distinct Markdown pair should count. Remove that pair and verify the link count drops.
5. Rename a note and a folder, then delete some files. Inspect the plugin's `data.json` for renamed and pruned keys. Change a late link and check that the earlier keys in `motion.space` and, after using Flat, `motion.plane` stay the same. Later frames should update. Changing a group’s ring eligibility can affect earlier frames. Move a note between folders and change its first tag under tag grouping. Verify that its saved group and coordinates follow the destination. Rename and delete an unrelated attachment and check that plugin data stays untouched. Reopen the vault and check cache reuse. Run **Recompute layout** to force a fresh solve. Check the progress bar on the large fixture.

## Preferences, performance and privacy

- Change English to Ukrainian and Auto. Test the ribbon, commands, settings, dates, counters and empty state. Test first-tag grouping with both inline tags and YAML tags. While playing, drag the color picker, then reset a group color. Verify that the legend and graph update together without resetting playback or the camera. Check the buttons, selector, tooltip and panels after switching themes. Edit exclusions, set a ten-second duration, reload and verify persistence.
- Compare High, Auto and Low on the same scene. Measure frame rate and input responsiveness during the busiest segment on a typical desktop. For a larger test, use disposable synthetic data around 2,000 notes and 4,000 links, then about 10,000 notes on Low. Record cold and cached load times separately.
- Switch tabs and minimize during playback. Edit a note from a different tab while the graph is hidden. Return after several seconds and check for a paused clock and a single catch-up refresh. Also edit during playback from another pane and confirm time, orbit and playing state persist. Close and reopen the graph repeatedly. Disable and re-enable the plugin with a tab open. Confirm the retained tab renders again without a blank or duplicate view. Check workspace restoration and that worker, frame, GPU and event-listener usage settles after close.
- Test without WebGL2 if supported by the host. The Canvas 2D view should still support the time slider, hover, click, orbit and group filters. If a WebGL context is lost and restored, expect a temporary 2D view followed by WebGL with the same playback state.
- Compare Markdown file hashes before and after a read-only session. Check that the only plugin persistence is settings, path-keyed positions and compressed keyframes in plugin data. Look for plugin-originated network activity in developer tools. Expect none. Ignore unrelated Obsidian core traffic.
