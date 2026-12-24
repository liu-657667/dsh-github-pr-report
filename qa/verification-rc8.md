# v1.0.0-rc.8 verification — 2026-12-24 Shanghai

Based on exact RC7 source SHA-256 f19086c28712ab229c470c5ed5ec5bca87d4b515ae137440b908140e833b5ca9. Only client, docs, QA and package manifest changed. No lib, storage, network, permission or artwork change.

- Weekly controls max 220px, compact 256px popover at normal desktop sizes, both rails retained; all five selectors have a single full-field button, decorative noninteractive chevron, consistent paper popovers, current selection, Escape/outside/focus. CI dropdown/input/action aligned in one wide row and stacked on narrow screens. Menus use available space above/below and scroll when necessary.
- 73/73 Node tests passed.
- Actual Chromium/React 18.3.1: 40 base layouts (5 widths x 2 languages x 4 modules), 50 open picker measurements (5 controls x 5 widths x 2 languages), no visual horizontal overflow, popup within frame, no unexpected requests/errors. Audit detected narrow English trend selector wrapping left; fixed right alignment and reran the entire matrix successfully.
- picker-ci.cjs: 15 actual position clicks (left/center/right x five components), all open correctly; calendar year boundary, historical selection, keyboard/Escape/outside; page size, trend, CI selection all update local state without GitHub calls; CI historical/unconfirmed/loading/zero jobs/cooldown and English reason retained. Four explicit simulated API calls.
- Browser smoke (100 PR rows, paging, search, bilingual exports, cache reload, cooldown) and zero unread/detail regression passed.
- Screenshots are isolated fixture data, not live user account. Mac DSH candidate installation pending.
