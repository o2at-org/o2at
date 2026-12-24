# O2AT

**Open Optical Audio Transport Project**

Website: https://o2at.net · Engineering wiki: https://wiki.o2at.net

Project identity and contributions are anchored on O2AT. See [CONTRIBUTORS.md](CONTRIBUTORS.md) for originator and editor attribution.

## Website

Static Astro publication for the Open Optical Audio Transport engineering proposal.

## Source and status

`public/downloads/O2AT_v0.2_Whitepaper.pdf` is the published specification; `public/specification/source-manifest.json` records its SHA-256. `spec/source/` and `spec/archive/` hold an older ODT edition. The site no longer publishes it, or the web edition generated from it (`src/pages/specification/_full.astro`; Astro ignores files that start with an underscore).

O2AT v0.2 is an engineering draft for review. This repository contains the website and illustrative tools. It does not claim a hardware prototype, measured clock performance, independent conformance result, certification or manufacturer endorsement.

### Rebuilt from release 0.1.35

Releases 0.1.2 to 0.1.35 were deployed without their source being committed. On 2026-12-24 the source was rebuilt from the live 0.1.35 files. A build matches that release byte for byte in 418 of 421 files. The exceptions are the feed page, where a script tag moved inside the document, and the architecture page and its stylesheet, which differ only in scoping attributes, file name and the order of two properties.

## Develop

Requirements: Node.js `>=22.23.4`, npm `>=9.6.5`, Python 3.11 or later, and the checked-in npm lockfile.

```sh
npm ci
npm run dev
npm test
npm run check
npm run build
npm run qa:browser
```

The browser QA command expects Google Chrome at its standard macOS path or `CHROME_PATH` pointing to an installed Chromium-based browser. It renders every route at 375, 768, 1440 and 1920 pixels, audits key routes with axe-core and checks keyboard navigation and the calculator.

`npm run build` writes only static files to `dist/`, then validates links, assets, labels, CSP-safe markup and hashes.

## Content maintenance

Edit pages in `src/pages/`. The 34 workflows and the text of their 112 diagrams are in `src/data/workflows.json`. When a stylesheet or script in `public/` changes, update the version constant in `src/layouts/BaseLayout.astro` so browsers fetch the new copy.

To publish a new specification, replace the PDF and update its hash, size and page count in `public/specification/source-manifest.json`.

The logo files in `public/brand/` are the supplied outlined vector masters. The superscript mark is used for the website; the baseline mark is retained for compact hardware identification.

Journal articles are editorial explanations and do not add requirements. The small `docs/publication/substack/` copies are local publication-ready text; they are not sent or scheduled automatically.

## Diagrams and numerical tools

`src/components/DiagramFigure.astro` shows a diagram with its heading, description, downloads and full-screen viewer. It reads `public/diagrams/<file>.svg` and `<file>-mobile.svg`, and `src/lib/inlineSvg.ts` prepares them for the page. Edit those SVG files directly: the program that drew the current versions was not recovered. The scripts `render-primary-diagrams.py` and `render-workflow-diagrams.py` draw the older versions and would overwrite the current ones, so they are no longer npm commands. Editable Mermaid sources are in `diagrams/`, and the supplied workflow pack is preserved byte for byte under `diagrams/workflows/source-pack/`.

Mermaid is not loaded from a third-party service, and SVGs use no embedded font. The bandwidth formulas and clock/FIFO model are isolated in `src/client/` and have numerical unit tests. Explore-page labels identify analytical and illustrative output.

Regenerate the social preview with `npm run render:social` on macOS. The script embeds paths from the supplied approved logo master and rasterises the card to PNG with the built-in `sips` utility.

## Contribution route

The issue template requests a source version, section, defect, evidence, proposed edit and compatibility effect. A proposal is not adopted until the maintainer publishes it as a numbered revision. Do not file credentials, private equipment details or personal information.

## Privacy

The static website has no backend, account, email collection, analytics or third-party embedded content. Standard web request logs may be maintained by the hosting operator; see `/privacy/`.

## Release and rollback

See `docs/release/README.md` for the static release workflow. Host-specific inventory, addresses, account details and rollback state are kept outside this public repository.
