# Changelog

## 0.4.1

- Potential is the default when no style is saved. Existing vaults keep their saved style, including Classic.
- Potential now lets you pull back to see the whole grid, zoom into a well and orbit 360° from a low side view to directly overhead. The grid fades at its edges.
- All six orbiting styles support smooth wheel and trackpad zoom, pinch, right-drag and Shift-drag to pan. Manual views hold through playback, replay, live edits and **Current view frozen** exports. **Reset view** resumes automatic framing.
- Made folder and tag names smaller and gave the legend its own scrolling area between the year and playback controls.
- Added **View panels** in the upper right, settings and commands to show or hide the toolbar and the year with its counters. Both choices persist independently of video export options.

## 0.4.0

- Increased the default gap between groups by about 37% on the synthetic vault, reduced the base node radius by 21% and made links 1.7× thicker with softer opacity.
- Added **Group spacing**, **Node size** and **Link thickness** sliders to settings and the graph toolbar for all eight styles. Spacing and size recalculate motion while preserving playback. Link thickness updates immediately.
- Added Normal Modes, Potential and Collapse in the graph tab, settings and video export. All three follow the live force layout and support group selection, seeking, camera controls and Share-safe export.
- Added vibrating strings, a deforming grid of gravitational wells and particle filaments between groups. Each effect responds to new links and has a simpler Canvas 2D fallback.
- Added eight-second synthetic clips, a side-by-side comparison and offline WebGL and video checks.

## 0.3.0

- Replaced fixed group positions with a force simulation. New links pull visible notes and their neighbours together, even across groups.
- Framed the dense core more closely and kept distant notes near the edge of the view.
- Gave each style distinct movement, from Flat’s spring response to Ink’s drawn strokes and Wow’s pulses.
- Added motion and density checks, five eight-second clips and a close-up of a link forming.

## 0.2.0

- Added local MP4 or WebM export with a date range, duration, resolution, frame rate, style, camera and privacy preview. Downloads are the default. Saving a new video in a vault folder requires an explicit selection.

## 0.1.0

- Added an animated graph tab for desktop Obsidian with playback, seeking, orbit, zoom and note opening.
- Added five styles with Classic as the default. Switch to Flat, Constellation, Ink or Wow in the tab or settings without restarting playback.
- Gave Flat a separate 2D layout, lighter links, and temporary link highlights on hover.
- Added local date inference, hollow markers for estimates, folder and tag groups, automatic colors and an outer ring for large sparse groups.
- Added evolving layouts in all five styles. New links pull notes together, clusters drift and the camera follows the graph.
- Added collision checks after projection, lighter links between groups, worker progress and compressed keyframes that can be reused after edits.
- Added English and Ukrainian controls, automatic quality and Canvas 2D fallback.
- Included synthetic vaults via a generator, offline checks and manual installation instructions.
