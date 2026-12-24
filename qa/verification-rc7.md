# v1.0.0-rc.7 verification — 2026-12-24 Shanghai

Based on exact RC6 source SHA-256 00df86a6adb2beb8881a69c7b8d61efc90ace9ed46f48dec2a140f7c5c131233. RC6 Mac accepted. Changed client UI, QA, version and bilingual docs only; lib, artwork, storage and permissions unchanged.

- Node: 73/73 pass.
- React 18.3.1 / Chromium actual rendering: 40 ZH/EN × 1440/1200/1024/768/390 × four modules, plus 20 picker-open measurements. Both triggers aligned, popup bounds and horizontal overflow, selected states, Esc. No unexpected requests or JS errors.
- Zero unread/detail regression preserved; CI and review verification and stale merge field; exact cached CI jump.
- Browser smoke: 100 unread / report rows, pagination, search, account, bilingual export, historical selection, rate-limit/reload, 390px, one explicit simulated request and no errors.
- picker-ci.cjs: fixed UTC 2026-01-05, exactly 16 eligible dates crossing year boundary, two historical reports, keyboard selection, dismissal/focus restoration, no network for date or history; CI historical snapshot, unconfirmed head, loading, actual zero jobs, cooldown, English reason. Four explicit simulated API calls only.
- Screenshots show isolated public-style fixture data, not a live GitHub account. RC7 macOS DSH installation remains pending.
