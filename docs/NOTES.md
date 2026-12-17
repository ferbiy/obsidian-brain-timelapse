# 0.4.1 verification notes

The installable files are in `release/0.4.1/`. The CommonJS entry point is generated from readable source using only Node built-ins. The plugin reads live Markdown files and resolved links. Plugin data holds settings, path-keyed positions and separate compressed 3D and Flat keyframes.

## Default style and panels

Fresh settings opened [Potential](screenshots/potential.png). The plugin saves the entire settings object, so a saved Classic may be the previous default or a deliberate choice. Both cases retain Classic.

In offline Chromium, `node tests/panels.cjs` measured 336 combinations of eight styles, English and Ukrainian, 5, 8 and 30 long folder names, and seven pane sizes from 640 × 340 to 1440 × 900, including 420 × 700. The smallest measured gap was 10 CSS pixels above and below the expanded legend. The last row remained reachable. Hiding the year increased the list height in every 30-folder case. Keyboard access, settings, commands, persistence after reload and independent export controls passed. The [desktop checklist](TEST-IN-OBSIDIAN.md#view-panels) covers the real host and themes.

## Potential camera

The old zoom changed the positions used to build the wells. The grid itself had fixed magnification and tilt, and its heading could change by only about 13° in either direction. Pulling back concentrated the masses and deepened the wells. At maximum pullback only 311 of 1,500 note centers remained visible in the 1440 × 900 synthetic vault. Restarting playback also reset the manual camera.

The camera now rotates the finished surface, moves back for an overview and narrows the field of view for close inspection. Tilt runs from 4.6° to 90° above the plane. The grid fades around its perimeter. The [five views](../README.md#explore-the-graph) show the same final frame.

In offline Chromium, `node tests/camera.cjs` kept all 1,500 notes in view at maximum pullback in each orbiting style. All 3,443 sampled picks matched their files. The test also checks wheel and pinch events, both pan gestures, replay, a live note addition and reset. Frozen projections matched the live view to within 0.001 pixel at 1080 pixels high, allowing for the change in aspect ratio. At 1280 × 720 the frozen Potential frame and live graph canvas matched pixel for pixel with overlays hidden.

The following appearance measurements and motion clips are from 0.4.0. The graph simulation and video overlays are unchanged in 0.4.1.

## Group spacing, node size and link thickness

On the 1,500-note synthetic vault, the new default increased the median gap by **37.1% in 3D** and **37.0% in Flat**. At the final frame, each core group gets a radius equal to its members’ median distance from its centroid in the layout plane. We subtract both radii from each pair’s centroid distance, then take each group’s smallest gap and report the median. The outer ring is excluded. The previous gaps were 28.8213 and 36.3634 layout units. Actual spacing depends on the vault’s links.

| Group spacing | Gap, 3D / Flat | Two-second contraction, 3D / Flat | Note travel, 3D / Flat | Group travel, 3D / Flat |
| --- | ---: | ---: | ---: | ---: |
| 0.5× | 31.4 / 35.9 | 50.4% / 54.4% | 19.3% / 21.4% | 20.8% / 22.4% |
| 1.0× | 39.5 / 49.8 | 48.7% / 52.7% | 20.8% / 23.7% | 24.6% / 25.4% |
| 2.0× | 67.0 / 69.4 | 46.5% / 49.1% | 23.2% / 24.8% | 25.1% / 29.7% |

The base radius fell 21%. Projection, degree, available space and zoom affect the size on screen. Links use 1.7× their prior width with reduced opacity. The physics styles use instanced triangle strips for links so WebGL drivers with a one-pixel line limit can show the difference. Existing example images and videos predate these adjustments.

At all three spacing levels, `node tests/motion.cjs` passed the motion, hull and angle checks. Across the original five styles, `node tests/motion-browser.cjs` found no overlapping pairs at the sampled times. The worst median nearest-neighbor distance was 2.85 radii at 1,500 notes and 2.18 at 10,000. Minimum final coverage was 10.17% and 5.17% respectively. The physics styles share the 3D solver and use their own projections, where strings, wells and filaments can overlap.

`node tests/spacing.cjs` checks both sets of controls, layout progress, saved values, reset, narrow panes, paused and running playback, and export during a pending adjustment. A burst of spacing and size changes ran one worker without scanning the vault again. Link thickness changed the rendered pixels in all eight styles while preserving keyframes and projected positions.

## Physics styles

Compare the [paired stills](styles/physics.jpg) or play the eight-second clips for [Normal Modes](motion/modes.mp4), [Potential](motion/potential.mp4) and [Collapse](motion/collapse.mp4). All six stills and three silent clips were drawn by the plugin’s export renderer from the 1,500-note synthetic vault, with every overlay hidden. The stills show 29 and 60 seconds. Each clip starts at 34 seconds and decodes to 192 frames at 1280 × 720, 24 fps.

The original studio studies used compositions set by hand. The plugin measures moving group centers from the same 3D keyframes as Classic. Its live chronology, folder positions and degree counts can differ from the studies. Normal Modes arranges strings in date order around a moving spine. Potential sums local and group masses into a 448 × 448 height field (448 × 384 in the clips) shared by picking, grid and links. Both use a compressed estimate of body length from file size and the end of frontmatter when available. Collapse samples particles along linked groups’ shared routes and colors the accumulated light by density. Its particle seeds depend on the note or link index. Every seek rebuilds the visible state from the clock. Canvas 2D keeps the projected markers and links with a simpler background.

Side-by-side reviews of mid-growth and final frames against the studio stills led to smoother folds, more space between the largest well and its foreground neighbor, and broader cosmic filaments. Frame sequences from each clip were also checked for motion. Small differences in group placement, screen edges and particle detail are expected. Curves, halos and wells deliberately overlap. Use the bright points for picking or select a group in the legend.

### Interaction and motion checks

`node tests/physics.cjs --check` passed in offline Chromium. All three kept the existing worker result, changed with the camera and group selection, recovered after forced WebGL context loss and returned identical image snapshots on repeated seeks and after graph replacement. The 5-note vault also ran with WebGL disabled. At 30 seconds, all 42 sampled note markers in each style picked the expected file. Of 821 projected centers, 821 were inside the tab in Normal Modes and Potential and 820 in Collapse.

To isolate the extra motion that each style adds to the underlying springs, the test held the solver keyframes and camera fixed and removed links from the latest 0.56 seconds. It compared the endpoints of links aged 0.14–0.56 seconds at five points in the animation. The median shift was **14.1 CSS pixels** for Normal Modes, **7.8** for Potential and **8.5** for Collapse at 1440 × 900.

### Throughput and laptop estimate

`node tests/physics.cjs --bench` ran on CPU WebGL2 (SwiftShader). Each row uses two warm-ups and 12 completed frames with a synchronous one-pixel readback per frame near the end. Placement is the mean of 80 additional calls without drawing, including interpolation, projection and any height-field work. The eight-group stress graphs have two links per note. The tab was 1440 × 900 at 1×. High used a 1440 × 900 canvas and a 2048 × 1280 light buffer. Low used 1080 × 675 for both.

| Style | Notes and quality | CPU WebGL fps | Placement ms | Vertices per frame, thousands | Illustrative hardware fps |
| --- | --- | ---: | ---: | ---: | ---: |
| Normal Modes | 2,000 High | 3.59 | 1.02 | 588 | 60 |
| Potential | 2,000 High | 3.82 | 6.22 | 615 | 44–60 |
| Collapse | 2,000 High | 3.34 | 1.25 | 1,002 | 40–60 |
| Normal Modes | 10,000 Low | 1.38 | 5.24 | 940 | 36–54 |
| Potential | 10,000 Low | 2.32 | 9.55 | 592 | 39–51 |
| Collapse | 10,000 Low | 1.21 | 6.85 | 730 | 39–55 |

**The 60 fps target still needs a laptop test.** The last column is a conditional budget for a 60 Hz display. It assumes the measured placement time, 4 ms for uploads, rasterization, bloom and compositing, and an effective 50–100 million shader vertices per second. For example, 1,002,000 vertices at 100 million per second take 10.02 ms, leaving 5.40 ms after 1.25 ms of placement in a 16.67 ms frame. The assumed GPU rates and 4 ms allowance are unmeasured. Overdraw in Collapse, expensive vertex functions, display scaling and power limits can lower throughput considerably. Software WebGL missed the real-time target in every case. See the [hardware test procedure](TEST-IN-OBSIDIAN.md#physics-styles-and-real-gpu-performance).

## Video export

The [sample](export/sample.webm) was downloaded from the toolbar using the full 1,500-note synthetic timeline, Classic, cinematic camera and Share-safe settings. Offline Chromium used SwiftShader with accelerated video encoding disabled. WebCodecs reported no H.264 encoder here and selected VP9. `ffprobe -count_frames` decoded 90 frames at 1280 × 720, 30 fps, 3.000 seconds, **1,454,016 bytes**. The 720p run processed 5.59 frames/s. A separate 30-frame 1920 × 1080 run processed **2.80 frames/s** from the export click to the download event, including graph rendering, software encoding and muxing. Throughput varies with the device and style.

The browser test recorded every text draw in the [preview](media/export-preview.png) and the sample. It found numbered groups on all 90 frames and no folder names or note titles. Unhiding the labels restored the real synthetic names. Hiding every overlay produced zero text draws. The test exercised the toolbar and command, previewed all eight styles, rejected an inverted range, canceled an in-progress job and checked that a 60 fps Flat export wrote exactly one file to an explicitly chosen mock vault folder. Default downloads made zero vault writes.

The export check also downloaded one second per physics style in Share-safe mode at 720p. Each VP9 stream decoded to 30 frames. Every frame showed numbered groups, with no synthetic folder names or note titles in any text draw. The measured export rates were 5.89 frames/s for Normal Modes, 6.73 for Potential and 6.41 for Collapse over the full timeline compressed to one second.

The MP4 check remuxed a known synthetic AVC keyframe three times and decoded all three frames with ffprobe. H.264 encoding in Electron, the native download flow, real vault writes and 4K performance remain desktop checks.

## Link motion

The old layout moved regularly spaced group anchors and confined each note inside a fixed circle around its anchor. The current solver has no slots. Seeded particles repel nearby particles in a grid, drift toward the graph center and feel a weak pull toward the current mean of their group. A new spring briefly has more influence than the older springs. They pass motion to neighbouring notes. Sparse groups have a soft outward force.

The clock leaves 1.25 seconds after each note enters before its links appear. This is a visual convention on a 60-second timeline. Obsidian supplies the present link graph without creation dates. This delay makes both endpoints visible before the pull. The last link has at least two seconds to settle.

`node tests/motion.cjs` measured all 3,069 links exactly at activation and two seconds later, using layout coordinates before projection. Note travel is the straight-line distance from entrance to finish, divided by the largest final pair distance. Group travel compares the mean positions of the seven core groups at 5 and 60 seconds with the same denominator. The sparse ring is included in note and link metrics.

| Median | 3D | Flat | Target |
| --- | ---: | ---: | ---: |
| Link contraction | 48.7% | 52.7% | ≥30% |
| Note travel | 20.8% | 23.7% | ≥15% |
| Group travel | 24.6% | 25.4% | ≥10% |

A control replay started from identical particles at five points in time, then withheld new springs. On 73 links the median contraction with new springs was 39.8% in 3D and 53.8% in Flat. With springs withheld it was 1.7% and 1.5%. In the [fixed close-up](motion/link-pull.mp4), an illustrative pair moves from 276 to 48 CSS pixels apart in two seconds.

The convex hulls of the core centroids filled 70.5% and 69.2% of their bounding rectangles, with aspect ratios of 1.72 and 1.94. The share of centroid pairs within five degrees of horizontal or vertical was 14.3% and 9.5%. The largest mean resultant length for fourfold, sixfold and eightfold angles was 0.26 and 0.47, below the 0.65 test limit. A regular lattice would concentrate directions at repeated angles.

## Camera and screen density for the original five styles

The camera follows smoothed 2.5th to 97.5th percentile core coordinates. A soft projection at the edges keeps outliers on the canvas. `node tests/motion-browser.cjs` samples the default camera at 30 Hz for 60 seconds at 1440 × 900. Screenshots at 27.875 seconds matched byte for byte after different slider jumps and direct seeks in every style. No non-finite projections appeared. The largest displacement between consecutive samples across all three spacing levels was 22.83 CSS pixels, within the 24-pixel bound.

At 8, 18, 30, 45 and 60 seconds, **0% of projected pairs overlapped** in all styles. Final coverage is the summed area of visible discs divided by the whole frame area, excluding glow and links. The gap column gives the median center-to-nearest-center distance in CSS pixels and as a multiple of the median node radius. The target is at most three radii. The 10,000-note check uses 20,000 links. All five final projections passed with zero overlapping pairs.

| Style | On-screen contraction | 1,500 coverage | 1,500 gap | 10,000 coverage | 10,000 gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Classic | 48.9% | 10.3% | 12.92 px / 2.40× | 5.3% | 2.81 px / 2.03× |
| Flat | 52.4% | 10.4% | 13.15 px / 2.49× | 7.7% | 3.53 px / 2.03× |
| Constellation | 47.2% | 10.3% | 12.53 px / 2.34× | 5.4% | 2.83 px / 2.05× |
| Ink | 49.0% | 10.6% | 14.56 px / 2.66× | 8.5% | 3.75 px / 2.02× |
| Wow | 49.2% | 10.9% | 12.97 px / 2.36× | 5.3% | 2.74 px / 2.05× |

The table uses the default 1.0× spacing. At the final frame the vertical span between outermost centers was 71–78% of the full tab height, with room for the toolbar and slider. It was 65–73% at eight seconds when the vault was still sparse. The [original five style clips](motion/) cover seconds 24–32 at 24 fps. The [hero GIF](media/hero.gif) is five seconds long at 960 × 540 and 5,447,123 bytes.

## Worker and cache

A cold run of `node tests/motion.cjs` measured key generation, relaxation and 16-bit base64 packing. The times exclude vault reads, worker startup, disk I/O and rendering. Sizes are UTF-8 bytes of each serialized motion cache, including frame keys and scales. Settings and separate path-keyed position snapshots are additional.

| Notes | Links | Frames | 3D time | 3D bytes | Flat time | Flat bytes |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,500 | 3,069 | 201 | 1,132 ms | 1,294,552 | 973 ms | 867,817 |
| 2,000 | 4,000 | 204 | 1,866 ms | 1,936,557 | 1,699 ms | 1,295,715 |
| 10,000 | 20,000 | 113 | 5,058 ms | 5,977,485 | 4,923 ms | 3,987,703 |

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
