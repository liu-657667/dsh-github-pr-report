# Isolated regression tests

Use Node 22+ in the repository. No DSH installation, login, working GitHub CLI, live account or token is needed. The source checkout and a packed client use the same entry.

```sh
npm test
npm run test:package
```

The packaging check creates a temporary tarball, compares every packaged file to its source, checks embedded art, imports the server plugin, and exercises registration of the command, five routes and three client slots. Set `SILKLETTER_PACKAGE_DIR` to keep a review copy. This tests a simulated ModuleLoader contract, not a live DSH host.

## Browser setup

Use an existing compatible runtime or prepare one in a disposable directory, outside the package. On Linux ensure Chinese fonts are installed. The workflow uses React 18 UMD. For React 19, also provide esbuild to bundle the React fixture in memory. The plugin client itself is read unchanged.

```sh
fixture=$(mktemp -d)
npm install --prefix "$fixture" --ignore-scripts --no-audit --no-fund react@18.3.1 react-dom@18.3.1 playwright@1.57.0
"$fixture/node_modules/.bin/playwright" install chromium
export NODE_PATH="$fixture/node_modules"
export SILKLETTER_QA_LAYOUT_DIR="$(mktemp -d)"
npm run test:browser
```

To reuse a Chromium binary, set `SILKLETTER_CHROMIUM` to its path. Linux installations with @sparticuz/chromium can select it with `SILKLETTER_SPARTICUZ=1`. To test an extracted package, use `node qa/run.cjs /path/to/package/client/client.js`.

## Evidence and boundaries

Each script launches a separate Chromium process. Only synthetic data and isolated browser storage are used. The local servers bind to loopback. The browser blocks off-origin requests. No profile from a running application is used. The test runner prints the output directory and returns failure if any fixture fails.

| Script | Coverage |
| --- | --- |
| browser-smoke.cjs | 100 unread rows, account edit/cancel, paging, raw Markdown, cross-module jumps, both export languages, cooldown, reopening |
| picker-ci.cjs | 15 trigger clicks, keyboard, outside click, 16 dates across New Year, saved reports, unavailable CI jobs, simulated cooldown |
| ci-copy.cjs | Stale or unconfirmed head, partial sources, failure location across pages, job link and bilingual Markdown text via isolated clipboard, denied copy |
| ci-rows.cjs | Workflow, check and commit-status headings, inline spacing, wrapping of 240-character names, action alignment and collapsed/expanded jobs in 14 bilingual layouts. Verifies job status, step-based categories, missing evidence and links |
| ci-job-alignment.cjs | Simultaneous passing and failing jobs in one workflow. Measures step names, badges, dividers and the copy action in 54 bilingual cases, including copy feedback and 240-character names |
| clipboard-host.cjs | Real iframe Clipboard API denial, absent API on an insecure origin, isolated legacy command, manual selection, focus recovery, expired activation and replacement of slash results |
| review-flow.cjs | First run, sidebar and overlay slots, local filters, shortcuts and guards, fork failures, 6/12/24, saved UTC dates, storage quota, contrast samples and reduced motion |
| ink-scroll.cjs | Real wheel scrolling, intermediate and final positions across 88 bilingual module states, 128-check receipt at the upper edge, contrast and footer separation in standalone and embedded layouts |
| layout-audit.cjs | 40 bilingual layouts, 50 open picker states, machine-readable measurements, plus the separate zero-unread, timestamps and inline CI test |

The output includes screenshots, `ci-rows.json`, `ci-job-alignment.json`, `ink-scroll.json`, `measurements.json` and `Silkletter-preview.html`. Open the HTML locally for a synthetic walkthrough. It uses memory-only data, blocks external navigation and provides a sample PR at `demo/ink-calendar#42`. Its buttons use simulated responses. Clipboard and downloaded Markdown require explicit actions. Run `node qa/preview.cjs` with the output directory set to recreate the preview alone.

[CI row verification](verification-ci-rows.md) · [Scroll and ink verification](verification-ink.md) · [Clipboard verification](verification-clipboard.md) · [Review decisions](muse-review.md) · [Local verification](verification-review.md) · [Historical RC8 baseline](verification-rc8.md)
