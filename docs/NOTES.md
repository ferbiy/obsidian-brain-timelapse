# 0.1.0 verification notes

The installable files are in `release/0.1.0/`. The CommonJS entry point is generated from readable source using only Node built-ins. The plugin reads live Markdown files and resolved links. Plugin data holds settings, path-keyed positions and separate compressed 3D and Flat keyframes.

## Video export

The [sample](export/sample.webm) was downloaded from the toolbar using the full 1,500-note synthetic timeline, Classic, cinematic camera and Share-safe settings. Offline Chromium used SwiftShader with accelerated video encoding disabled. WebCodecs reported no H.264 encoder here and selected VP9. `ffprobe -count_frames` decoded 90 frames at 1280 × 720, 30 fps, 3.000 seconds, **1,166,354 bytes**. The 720p run processed 23.62 frames/s. A separate 30-frame 1920 × 1080 run processed **11.50 frames/s** from the export click to the download event, including graph rendering, software encoding and muxing. The optional 4K run also decoded all 30 frames at 3840 × 2160 and processed 4.31 frames/s. The sample played and sought forward and backward in Chromium. Throughput varies with the device and style.

The browser test recorded every text draw in the [preview](media/export-preview.png) and the sample. It found numbered groups on all 90 frames and no folder names or note titles. Unhiding the labels restored the real synthetic names. Hiding every overlay produced zero text draws. The test exercised the toolbar and command, previewed all five styles, rejected an inverted range, canceled an in-progress job and checked that a 60 fps Flat export wrote exactly one file to an explicitly chosen mock vault folder. Default downloads made zero vault writes.

The MP4 check remuxed a known synthetic AVC keyframe three times and decoded all three frames with ffprobe. H.264 encoding in Electron, the native download flow, real vault writes and 4K performance remain desktop checks.

## Motion and cache measurements

Each worker step adds a batch of notes and their available links to the previous positions. Short spring and collision passes let existing notes move. Playback uses cubic Hermite interpolation for the positions and framing, then separates projected discs before drawing and picking. The [Classic](motion/classic.mp4) and [Flat](motion/flat.mp4) clips show seconds 24–30 of the synthetic vault at 24 fps. The [README animation](media/hero.gif) is six seconds long at 960 × 600 and 4,435,318 bytes.

A cold run of `node tests/motion.cjs` measured the solver in Node, including key generation, relaxation and 16-bit base64 packing. The times exclude vault reads, worker startup, disk I/O and rendering. Sizes are UTF-8 bytes of each serialized motion cache, including frame keys and scales. Settings and the separate path-keyed position snapshots are additional.

| Notes | Links | Frames | 3D time | 3D bytes | Flat time | Flat bytes |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,500 | 3,069 | 131 | 578 ms | 825,356 | 446 ms | 553,358 |
| 2,000 | 4,000 | 131 | 671 ms | 1,097,442 | 609 ms | 734,963 |
| 10,000 | 20,000 | 54 | 1,039 ms | 2,370,002 | 1,085 ms | 1,581,414 |

The first row uses the generated vault. The larger cases use eight synthetic groups. Both layouts reused 125 of 131 frames after deleting the last link and produced the same packed data as a cold rebuild. An early edit, a change to ring membership or a change in keyframe spacing can invalidate more frames. Calendar timing is assigned again after each edit.

The offline browser check sampled 1,801 positions in time per style at 30 Hz and 1440 × 900. All projected coordinates and radii were finite. The largest displacement of an existing point between samples was 21.04 CSS pixels in Ink during the opening second. The limit was 24 pixels. Screenshots at 27.875 seconds matched byte for byte after different jump orders using the slider and `player.seek(t)`.

At 8, 18, 30, 45 and 60 seconds, **0% of projected note pairs overlapped** in each of the five styles. The test measures visible discs, excluding decorative glow. Each cluster circle extends from its mean projected center to its most distant disc edge. The sparse outer ring counts in the pair check and is excluded from the filled-circle comparison. The deepest intersection was 2.06% of the two radii added together in Wow at 8 seconds, below the 8% test limit. All other samples had separate cluster circles.

## Local results

- Syntax checks and Node smoke tests passed. They cover date priority and calendar bounds, exclusions, tags, colors, deduplicated links, timing, deterministic layout, cache reuse, folder moves, first-tag changes, startup before metadata resolution, language fallbacks and save counts for rename/delete events. Simulated worker creation and execution failures produced the same positions as a direct solve. A timer ran between chunks, and cancellation discarded an unfinished solve.
- The generator produced 0, 5 and 1,500 Markdown files. The large fixture has eight top-level folders, 3,055 wikilinks and 14 Markdown links. The mock resolved 3,069 distinct pairs. The 360 daily entries went to the outer ring.
- Offline Chromium ran the release code with a fake Obsidian host, actual Blob workers and CPU WebGL2 via SwiftShader. All three vaults passed. Three PNGs in [screenshots](screenshots/) come exclusively from the large fixture. The tests also exercised forced Canvas 2D, WebGL loss and restoration, hidden-tab deferral, picking, note opening, language changes, retained tabs on re-enable and light-theme CSS variables. Live edits kept the same scene and canvas during playback. A burst of color changes produced one save without a new vault scan.
- The [style comparison](styles/sheet.jpg) shows three moments from the same timeline, with full-size PNGs in [styles](styles/). Classic, Flat, Constellation, Ink and Wow agreed at 8 seconds (190 notes and 60 links), 30 seconds (801 and 882) and 60 seconds (1,500 and 3,069). Switching styles preserved playback and the highlighted group without a new vault scan. Flat used one additional worker run for its separate cache. Each style passed hover, opening, playback and legend checks. Flat and Ink were also inspected in dark mode.
- The [Flat comparison](styles/flat-before-after.jpg) uses the original Flat stills above the new layout. The [dark preview](styles/flat-v2-dark.png) shows the final frame. Flat passed collision and control clearance checks at 1,500, 2,000 and 10,000 notes. The browser test also checked pan, wheel zoom, centering, narrow panes, and temporary link highlights on node and legend hover.
- Additional in-memory browser checks passed at 2,000 notes / 4,000 links and 10,000 notes / 20,000 links. Auto uses low quality for the larger graph. Some points at this scale have subpixel radii at the default zoom. Zooming in makes them easier to see.

## Decisions and limits

The view starts paused on the latest month. Calendar gaps get a small fixed share of playback. Births and new visible links share most of it. Links reflect the current vault, so historical link edit times cannot be recovered. Invalid creation times fall back to today. Ring density uses unique links touching a group, counting internal links once. Grouping changes reset the layout. Notes changing groups or ring eligibility are repositioned. Full rebuilds wait for a visible view. The first layout uses completed file and link caches or waits for the resolution event.

The mock cannot establish desktop API compatibility, indexing behavior, theme interactions or real GPU smoothness. The coordinator has a [desktop checklist](TEST-IN-OBSIDIAN.md). Before directory submission, confirm rights to the supplied scene and check directory name availability. The export tests run locally and do not publish or upload files.
