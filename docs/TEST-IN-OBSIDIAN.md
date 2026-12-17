# Desktop acceptance checklist

Run on Obsidian desktop 1.5.0 and a current version. Record the app and installer versions, OS, GPU, quality and any console errors. Start with disposable vaults. Keep screenshots and logs from personal vaults private.

## Setup

1. From the repository root run `node scripts/build.mjs` and `node scripts/make-test-vault.mjs`. The generator prepares three independent folders. Each contains the release files and an enabled community-plugin entry.
2. Open each folder as a vault. Allow community plugins if required. Wait for metadata indexing. Test offline, with other community plugins disabled.
3. Check both the orbit ribbon action and **Open graph timelapse**. Repeating the command should reveal the same tab. No hotkeys should be added.

## Vault checks

- **test-vault-empty** should show a useful empty state and no errors. Create a Markdown note, wait for the refreshed graph, then delete it and check that the empty state returns.
- **test-vault-tiny** should end at five notes and four links. Check play, pause, replay, seek in both directions, wheel zoom, drag, reset, hover, and opening a note in another tab. A drag must not open a file.
- **test-vault** should show eight folders, 1,500 notes and 3,069 unique links once indexed. Check the daily log's 360 points on the outer spiral. Inspect any count mismatch using Obsidian's resolved links, including Markdown links. Early years should pass quickly and the last two years should occupy most of playback.
- Try a small split pane, a detached window, dark and light themes, and a high-DPI screen. Check legend scrolling, collapsing, group highlighting and readable controls. The label of a note with markup-like punctuation must remain plain text.

## Live changes and dates

1. In the tiny vault create a root file named `2020_02_29 trial.md` with `date: 2018-03-04` in YAML, `2003-01-02` in its body and a link to an existing note. It should appear in March 2018 as a solid point near its neighbour. Remove the property to see February 2020.
2. Rename it to remove the date. Add a later and an earlier valid day to the body, plus an impossible day and a future date. The earliest valid body day should win and the point should be hollow. Remove all body dates to exercise the creation-time fallback.
3. Try a custom property followed by a list in `dates`, a compact date in a parent folder, a root file, nested templates, Unicode names and duplicate basenames. Check property priority, exclusions and exact-path opening.
4. Add repeated links, a reverse link, a self-link and a link to an image. Only the distinct Markdown pair should count. Remove that pair and verify the link count drops.
5. Rename a note and a folder, then delete some files. Inspect the plugin's `data.json` for renamed and pruned keys. Existing coordinates should remain stable through ordinary additions unless a group changes spiral eligibility. Reopen the vault and check cache reuse. Run **Recompute layout** to force a fresh solve.

## Preferences, performance and privacy

- Change English to Ukrainian and Auto. Test the ribbon, commands, settings, dates, counters and empty state. Test first-tag grouping with both inline tags and YAML tags. Change and reset a group color. Edit exclusions, set a ten-second duration, reload and verify persistence.
- Compare High, Auto and Low on the same scene. Measure frame rate and input responsiveness during the busiest segment on a typical desktop. For a larger test, use disposable synthetic data around 2,000 notes and 4,000 links, then about 10,000 notes on Low. Record cold and cached load times separately.
- Switch tabs and minimize during playback. Return after several seconds and check for a paused clock while hidden. Close and reopen the graph repeatedly. Disable and re-enable the plugin with a tab open. Check workspace restoration and that worker, frame, GPU and event-listener usage settles after close.
- Test without WebGL2 if supported by the host. The Canvas 2D view should still support the time slider, hover, click, orbit and group filters.
- Compare Markdown file hashes before and after a read-only session. Check that the only plugin persistence is settings and path-keyed positions in plugin data. Look for plugin-originated network activity in developer tools. Expect none. Ignore unrelated Obsidian core traffic.
