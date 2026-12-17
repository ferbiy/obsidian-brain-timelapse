# Code and assets

The release contains project JavaScript, GLSL and CSS under the repository's MIT license. The renderer, shaders, controls and force layout adapt the scene source supplied by the project owner. No private vault data, soundtrack, Three.js distribution, fonts or external assets are included. Before publication the owner should confirm the supplied source can be distributed under MIT.

Classic adapts the supplied point and link effects directly to WebGL2. The skies, stars and paper texture are generated locally. Normal Modes, Potential and Collapse adapt the supplied studio studies into WebGL2 shaders and live projections. All group locations come from the plugin’s layout. The studio executable, reference graph and rendered frames are excluded. The eight styles add no third-party dependencies.

The MP4 and WebM muxers in `src/mux.js` were written for this project and are bundled under the repository’s MIT license. Obsidian’s desktop runtime supplies WebCodecs and the available H.264 and VP9 encoders. No codec binaries or external muxer packages are distributed.

Obsidian supplies its own API and icons at runtime. Neither Obsidian nor an icon package is redistributed. Typography uses the host interface font and system fallbacks. Screenshot fixtures use simple geometric test icons drawn in the mock host.

The build and fixture generator use Node built-ins. Browser tests use an independently installed Playwright and Chromium. Local FFmpeg encodes the README motion demos and GIF. The export tests use ffprobe to inspect output. The sample in `docs/export/` is encoded by the plugin itself. These tools’ source and binaries are outside this distribution. All screenshots and fixture content come from the synthetic examples.
