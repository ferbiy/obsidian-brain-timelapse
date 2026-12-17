# 0.1.0 verification notes

The installable files are in `release/0.1.0/`. The CommonJS entry point is generated from readable source using only Node built-ins. The plugin reads live Markdown files and resolved links. Plugin data holds settings and path-keyed positions. Each position now includes its group name and ring flag. Older positions are regenerated once.

## Local results

- Syntax checks and Node smoke tests passed. They cover date priority and calendar bounds, exclusions, tags, colors, deduplicated links, timing, deterministic layout, cached insertion, folder moves, first-tag changes, startup before metadata resolution, language fallbacks and save counts for rename/delete events. Simulated worker creation and execution failures produced the same positions as a direct solve. A timer ran between chunks, and cancellation discarded an unfinished solve.
- The generator produced 0, 5 and 1,500 Markdown files. The large fixture has eight top-level folders, 3,055 wikilinks and 14 Markdown links. The mock resolved 3,069 distinct pairs. The 360 daily entries went to the spiral.
- Offline Chromium ran the release code with a fake Obsidian host, actual Blob workers and CPU WebGL2 via SwiftShader. All three vaults passed. Three PNGs in [screenshots](screenshots/) come exclusively from the large fixture. The tests also exercised forced Canvas 2D, WebGL loss and restoration, hidden-tab deferral, picking, note opening, language changes, retained tabs on re-enable and light-theme CSS variables. Live edits kept the same scene and canvas during playback. A burst of color changes produced one save without a new vault scan.
- Additional in-memory browser checks passed at 2,000 notes / 4,000 links and 10,000 notes / 20,000 links. A representative Node run took about 1.1 and 5.1 seconds respectively for cold layout. Reusing the 10,000 cached positions and checking equality took about 46 ms. These measurements cover layout on this machine. Desktop rendering speed still needs a device test.

## Decisions and limits

The view starts paused on the latest month. Calendar gaps get a small fixed share of playback. Births and new visible links share most of it. Links reflect the current vault, so historical link edit times cannot be recovered. Invalid creation times fall back to today. Ring density uses unique links touching a group, counting internal links once. Grouping changes reset the layout. Notes changing groups or spiral eligibility are repositioned. Full rebuilds wait for a visible view. The first layout uses completed file and link caches or waits for the resolution event.

The mock cannot establish desktop API compatibility, indexing behavior, theme interactions or real GPU smoothness. The coordinator has a [desktop checklist](TEST-IN-OBSIDIAN.md). Before public release, confirm rights to the supplied scene, replace the author placeholders in the license and manifest, rebuild and check directory name availability. No publication or upload was performed.
