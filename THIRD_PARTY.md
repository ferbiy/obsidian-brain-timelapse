# Code and assets

The release contains project JavaScript, GLSL and CSS under the repository's MIT license. The renderer, shaders, controls and force layout adapt the scene source supplied by the project owner. No private vault data, soundtrack, Three.js distribution, fonts or external assets are included. Before publication the owner should confirm the supplied source can be distributed under MIT and fill in the author credit.

Classic adapts the supplied point and link effects directly to WebGL2. The skies, stars and paper texture are generated locally. The five styles add no third-party dependencies.

Obsidian supplies its own API and icons at runtime. Neither Obsidian nor an icon package is redistributed. Typography uses the host interface font and system fallbacks. Screenshot fixtures use simple geometric test icons drawn in the mock host.

The build and fixture generator use Node built-ins. Browser tests use an independently installed Playwright and Chromium. A local FFmpeg installation encodes the synthetic demo videos and GIF. These tools’ source and binaries are outside this distribution. All screenshots and fixture content come from the synthetic examples.
