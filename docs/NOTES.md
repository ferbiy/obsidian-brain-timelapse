# 0.1.0 verification notes

The installable files are in `release/0.1.0/`. The CommonJS entry point is generated from readable source using only Node built-ins. The plugin reads live Markdown files and resolved links. Its only persistent state is settings and path-keyed positions in plugin data.

## Local results

- Syntax checks and Node smoke tests passed. They cover date priority and calendar bounds, exclusions, tags, colors, deduplicated links, timing, deterministic layout, cached insertion and path changes.
- The generator produced 0, 5 and 1,500 Markdown files. The large fixture has eight top-level folders, 3,055 wikilinks and 14 Markdown links. The mock resolved 3,069 distinct pairs. The 360 daily entries went to the spiral.
- Offline Chromium ran the release code with a fake Obsidian host, actual Blob workers and CPU WebGL2 via SwiftShader. All three vaults passed. Three PNGs in [screenshots](screenshots/) come exclusively from the large fixture. The tests also exercised forced Canvas 2D, WebGL context loss, hiding and resuming, picking, note opening, language changes and live path updates.
- Additional in-memory browser checks passed at 2,000 notes / 4,000 links and 10,000 notes / 20,000 links. A representative Node run took about 0.9 and 3 seconds respectively for cold layout. Reusing the 10,000 cached positions and checking equality took about 45 ms. These are solver timings on this machine, not frame-rate measurements.

## Decisions and limits

The view starts paused on the latest month. Calendar gaps get a small fixed share of playback. Births and new visible links share most of it. Links reflect the current vault, so historical link edit times cannot be recovered. Invalid creation times fall back to today. Ring density uses unique links touching a group, counting internal links once. Grouping changes reset the layout. Cached notes whose ring eligibility changes are repositioned.

The mock cannot establish desktop API compatibility, indexing behavior, theme interactions or real GPU smoothness. The coordinator has a [desktop checklist](TEST-IN-OBSIDIAN.md). Before public release, confirm rights to the supplied scene, replace the author placeholders in the license and manifest, rebuild and check directory name availability. No publication or upload was performed.
