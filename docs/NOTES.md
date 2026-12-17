# 0.3.0 verification notes

The installable files are in `release/0.3.0/`. The CommonJS entry point is generated from readable source using only Node built-ins. The plugin reads live Markdown files and resolved links. Plugin data holds settings, path-keyed positions and separate compressed 3D and Flat keyframes.

## Video export

The [sample](export/sample.webm) was downloaded from the toolbar using the full 1,500-note synthetic timeline, Classic, cinematic camera and Share-safe settings. Offline Chromium used SwiftShader with accelerated video encoding disabled. WebCodecs reported no H.264 encoder here and selected VP9. `ffprobe -count_frames` decoded 90 frames at 1280 × 720, 30 fps, 3.000 seconds, **1,454,016 bytes**. The 720p run processed 5.59 frames/s. A separate 30-frame 1920 × 1080 run processed **2.80 frames/s** from the export click to the download event, including graph rendering, software encoding and muxing. Throughput varies with the device and style.

The browser test recorded every text draw in the [preview](media/export-preview.png) and the sample. It found numbered groups on all 90 frames and no folder names or note titles. Unhiding the labels restored the real synthetic names. Hiding every overlay produced zero text draws. The test exercised the toolbar and command, previewed all five styles, rejected an inverted range, canceled an in-progress job and checked that a 60 fps Flat export wrote exactly one file to an explicitly chosen mock vault folder. Default downloads made zero vault writes.

The MP4 check remuxed a known synthetic AVC keyframe three times and decoded all three frames with ffprobe. H.264 encoding in Electron, the native download flow, real vault writes and 4K performance remain desktop checks.

## Link motion

The old layout moved regularly spaced group anchors and confined each note inside a fixed circle around its anchor. The current solver has no slots. Seeded particles repel nearby particles in a grid, drift toward the graph center and feel a weak pull toward the current mean of their group. A new spring briefly has more influence than the older springs. They pass motion to neighbouring notes. Sparse groups have a soft outward force.

The clock leaves 1.25 seconds after each note enters before its links appear. This is a visual convention on a 60-second timeline. Obsidian supplies the present link graph without creation dates. This delay makes both endpoints visible before the pull. The last link has at least two seconds to settle.

`node tests/motion.cjs` measured all 3,069 links exactly at activation and two seconds later, using layout coordinates before projection. Note travel is the straight-line distance from entrance to finish, divided by the largest final pair distance. Group travel compares the mean positions of the seven core groups at 5 and 60 seconds with the same denominator. The sparse ring is included in note and link metrics.

| Median | 3D | Flat | Target |
| --- | ---: | ---: | ---: |
| Link contraction | 44.2% | 48.9% | ≥30% |
| Note travel | 20.2% | 22.7% | ≥15% |
| Group travel | 22.7% | 23.6% | ≥10% |

A control replay started from identical particles at five points in time, then withheld new springs. On 73 links the median contraction with new springs was 37.0% in 3D and 39.8% in Flat. With springs withheld it was 2.8% and 3.8%. In the [fixed close-up](motion/link-pull.mp4), an illustrative pair moves from 276 to 48 CSS pixels apart in two seconds.

The convex hulls of the core centroids filled 69.9% and 69.8% of their bounding rectangles, with aspect ratios of 1.61 and 1.89. The share of centroid pairs within five degrees of horizontal or vertical was 0% and 14.3%. The largest mean resultant length for fourfold, sixfold and eightfold angles was 0.23 and 0.47, below the 0.65 test limit. A regular lattice would concentrate directions at repeated angles.

## Camera and screen density

The camera follows smoothed 2.5th to 97.5th percentile core coordinates. A soft projection at the edges keeps outliers on the canvas. `node tests/motion-browser.cjs` samples the default camera at 30 Hz for 60 seconds at 1440 × 900. Screenshots at 27.875 seconds matched byte for byte after different slider jumps and direct seeks in every style. No non-finite projections appeared. The largest displacement between consecutive samples was 23.63 CSS pixels, within the 24-pixel bound.

At 8, 18, 30, 45 and 60 seconds, **0% of projected pairs overlapped** in all styles. Final coverage is the summed area of visible discs divided by the whole frame area, excluding glow and links. The gap column gives the median center-to-nearest-center distance in CSS pixels and as a multiple of the median node radius. The target is at most three radii. The 10,000-note check uses 20,000 links. All five final projections passed with zero overlapping pairs.

| Style | On-screen contraction | 1,500 coverage | 1,500 gap | 10,000 coverage | 10,000 gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Classic | 44.7% | 14.2% | 14.44 px / 2.17× | 6.0% | 3.03 px / 2.01× |
| Flat | 49.0% | 13.6% | 14.63 px / 2.29× | 8.2% | 3.67 px / 2.02× |
| Constellation | 43.5% | 13.3% | 13.90 px / 2.16× | 6.1% | 3.06 px / 2.00× |
| Ink | 44.3% | 15.8% | 15.79 px / 2.26× | 9.2% | 3.87 px / 2.01× |
| Wow | 45.1% | 15.8% | 14.88 px / 2.12× | 6.1% | 2.99 px / 2.04× |

At the final frame the vertical span between outermost centers was 71–75% of the full tab height, with room for the toolbar and slider. It was 62–70% at eight seconds when the vault was still sparse. The [style clips](motion/) cover seconds 24–32 at 24 fps. The [hero GIF](media/hero.gif) is five seconds long at 960 × 540 and 5,447,123 bytes.

## Worker and cache

A cold run of `node tests/motion.cjs` measured key generation, relaxation and 16-bit base64 packing. The times exclude vault reads, worker startup, disk I/O and rendering. Sizes are UTF-8 bytes of each serialized motion cache, including frame keys and scales. Settings and separate path-keyed position snapshots are additional.

| Notes | Links | Frames | 3D time | 3D bytes | Flat time | Flat bytes |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,500 | 3,069 | 201 | 1,415 ms | 1,294,551 | 1,224 ms | 867,796 |
| 2,000 | 4,000 | 204 | 1,971 ms | 1,936,554 | 1,910 ms | 1,295,728 |
| 10,000 | 20,000 | 113 | 6,096 ms | 5,977,467 | 6,299 ms | 3,987,703 |

The first row uses the generated vault. The larger cases use eight synthetic groups. Both layouts reused 188 of 201 frames after deleting the last link at fixed birth times and produced the same packed data as a cold rebuild. An early edit, a change to ring membership or a change to the link activation schedule can invalidate more frames.

## Local results

- Syntax checks and Node smoke tests passed. They cover date priority and calendar bounds, exclusions, tags, colors, deduplicated links, timing, deterministic layout, cache reuse, folder moves, first-tag changes, startup before metadata resolution, language fallbacks and save counts for rename/delete events. Simulated worker creation and execution failures produced the same positions as a direct solve. A timer ran between chunks, and cancellation discarded an unfinished solve.
- The generator produced 0, 5 and 1,500 Markdown files. The large fixture has eight top-level folders, 3,055 wikilinks and 14 Markdown links. The mock resolved 3,069 distinct pairs. The 360 daily entries went to the outer ring.
- Offline Chromium ran the release code with a fake Obsidian host, actual Blob workers and CPU WebGL2 via SwiftShader. All three vaults passed. Three PNGs in [screenshots](screenshots/) come exclusively from the large fixture. The tests also exercised forced Canvas 2D, WebGL loss and restoration, hidden-tab deferral, picking, note opening, language changes, retained tabs on re-enable and light-theme CSS variables. Live edits kept the same scene and canvas during playback. A burst of color changes produced one save without a new vault scan.
- The [style comparison](styles/sheet.jpg) shows three moments from the same timeline, with full-size PNGs in [styles](styles/). Classic, Flat, Constellation, Ink and Wow agreed at 8 seconds (195 notes and 49 links), 30 seconds (821 and 849) and 60 seconds (1,500 and 3,069). Switching styles preserved playback and the highlighted group without a new vault scan. Flat used one additional worker run for its separate cache. Each style passed hover, opening, playback and legend checks. Flat and Ink were also inspected in dark mode.
- The [Flat comparison](styles/flat-before-after.jpg) uses the original Flat stills above the new layout. The [dark preview](styles/flat-v2-dark.png) shows the final frame. Flat passed collision and control clearance checks at 1,500, 2,000 and 10,000 notes. The browser test also checked pan, wheel zoom, centering, narrow panes, and temporary link highlights on node and legend hover.
- Additional in-memory browser checks passed at 2,000 notes / 4,000 links and 10,000 notes / 20,000 links. Auto uses low quality for the larger graph. Some points at this scale have subpixel radii at the default zoom. Zooming in makes them easier to see.

## Decisions and limits

The view starts paused on the latest month. Calendar gaps get a small fixed share of playback. Births and new visible links share most of it. Links reflect the current vault, so historical link edit times cannot be recovered. Invalid creation times fall back to today. Ring density uses unique links touching a group, counting internal links once. Grouping changes reset the layout. Notes changing groups or ring eligibility are repositioned. Full rebuilds wait for a visible view. The first layout uses completed file and link caches or waits for the resolution event.

The mock cannot establish desktop API compatibility, indexing behavior, theme interactions or real GPU smoothness. The coordinator has a [desktop checklist](TEST-IN-OBSIDIAN.md). Before directory submission, confirm rights to the supplied scene and check directory name availability. The export tests run locally and do not publish or upload files.
