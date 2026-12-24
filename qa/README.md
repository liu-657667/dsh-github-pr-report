# Browser regression fixture (optional; Linux)
This fixture runs the shipped client with real React and Chromium, a local HTTP server and synthetic data. It makes no real GitHub requests or writes. The normal test suite has no dependencies: `npm test`.
For optional browser verification, install React 18.3.1, React DOM 18.3.1, Playwright and @sparticuz/chromium in a separate temporary directory, then make that directory's node_modules available with NODE_PATH (Node 22+). Run `node qa/browser-smoke.cjs`. The fixture writes screenshots to /tmp (or SILKLETTER_QA_DESKTOP / SILKLETTER_QA_NARROW).

For the four-module geometric layout test run `node qa/layout-audit.cjs`. The test measures 40 combinations, writes screenshots to /tmp/silkletter-layout (or SILKLETTER_QA_LAYOUT_DIR), and requires no live network calls.

Set `SILKLETTER_LAYOUT_ONLY_EMPTY=1` to check the saved zero-unread attention view with mixed current/unverified timestamps and symmetric card inset.
