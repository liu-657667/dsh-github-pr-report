window.__ModuleLoader__.load({
  id: "dsh-github-pr-report",
  factory: require => {
    const { createElement: h, useEffect, useRef, useState, useSyncExternalStore } = require('react');
    const name = 'github-pr-report-result';
    const titleId = 'dsh-pr-report-heading';
    const gh = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:pull\/\d+(?:#issuecomment-\d+)?|actions\/runs\/\d+)$/;
    const entities = s => s.replace(/&#(\d{1,7});/g, (whole, n) => Number(n) <= 0x10ffff ? String.fromCodePoint(Number(n)) : whole);
    const statusPrefix = /：(?!\s)(?=Draft；|合并冲突[、；]|人工要求修改[、；]|机器人评审过期[、；]|检查失败作业[、；]|\[?(?:主 CI|CI |无主 CI 记录|详情未核实|工作流报失败))/;
    const mdLink = /\[([^\]\n]+)\]\((https:\/\/github\.com\/[^\s)]+)\)/g;
    const partialWarning = /^\d+ 条开放 PR 的详情未完整核实，不代表没有阻塞。$/;
    const rateLimit = /^(?:(CI(?: 作业)?|评论|人工评审)：)?(触发 GitHub API 限额(?:，(?:请稍后重试|预计 .+?（UTC）恢复))?)$/;
    function compactMissing(field) {
      const prefix = '未完整核实：';
      if (!field.startsWith(prefix)) return field;
      const groups = new Map();
      const notes = new Set();
      for (const detail of field.slice(prefix.length).split('、')) {
        const match = rateLimit.exec(detail);
        if (!match) { notes.add(detail); continue; }
        const [, area, reason] = match;
        if (!groups.has(reason)) groups.set(reason, new Set());
        if (area) groups.get(reason).add(area);
      }
      return prefix + [...notes, ...Array.from(groups, ([reason, areas]) =>
        areas.size ? [...areas].join('、') + '：' + reason : reason)].join('；');
    }
    function parseReport(raw) {
      const result = { login: '', stats: [], time: '', warnings: [], groups: [] };
      const warnings = new Map();
      let group;
      for (const line of raw.split('\n')) {
        const title = /^# GitHub PR 报告：@([a-z\d-]+)$/i.exec(line);
        if (title) { result.login = title[1]; continue; }
        const counts = /^公开 PR 搜索：开放 \*\*(\d+)\*\*，已合并 \*\*(\d+)\*\*，关闭未合并 \*\*(\d+)\*\*；已发现 (\d+) 条。$/.exec(line);
        if (counts) { result.stats = counts.slice(1).map(Number); continue; }
        if (line.startsWith('生成时间（UTC）：')) {
          const value = line.slice('生成时间（UTC）：'.length);
          if (Number.isFinite(Date.parse(value))) result.time = value;
          continue;
        }
        if (line.startsWith('⚠️ ')) {
          const warning = line.slice(3);
          warnings.set(partialWarning.test(warning) ? 'partial-details' : warning, warning);
          continue;
        }
        if (line.startsWith('## ')) { group = { title: line.slice(3), items: [], note: '' }; result.groups.push(group); continue; }
        if (!group || !line.trim()) continue;
        const item = /^- (?:(\d{4}-\d\d-\d\d|日期未知) )?\[([^\]]+)\]\(([^)]+)\)\s*(.*)$/.exec(line);
        if (!item || !gh.test(item[3])) { if (!group.items.length) group.note = entities(line); continue; }
        const [, date, label, url, rest] = item;
        const split = rest.search(statusPrefix);
        const summary = split < 0 ? '' : rest.slice(split + 1);
        const links = [...summary.matchAll(mdLink)].filter(m => gh.test(m[2])).map(m => [entities(m[1]), m[2]]);
        const fields = entities(summary.replace(mdLink, '$1')).split('；').filter(Boolean);
        const tags = fields.filter(f => !/^(未完整核实：|合并状态待计算|ClawSweeper 评审)/.test(f)).flatMap(f => f.split('、'));
        const partial = fields.some(f => /^(未完整核实：|合并状态待计算|详情未核实|CI 未核实)/.test(f));
        const notes = fields.filter(f => /^(未完整核实：|合并状态待计算)/.test(f)).map(compactMissing);
        group.items.push({ date, label, url, title: entities(split < 0 ? rest : rest.slice(0, split)), tags, partial, notes, links });
      }
      result.warnings = [...warnings.values()];
      return result;
    }
    const css = `
:is(.prr-dialog,.prr-page){box-sizing:border-box;width:min(56rem,94vw);max-width:none;max-height:min(86vh,56rem);border:1px solid var(--prr-edge);border-radius:10px;padding:0;background:var(--prr-bg);color:var(--prr-text);box-shadow:0 28px 90px #211e1890;font:14px/1.55 system-ui,"PingFang SC",sans-serif;--prr-mono:ui-monospace,SFMono-Regular,Consolas,monospace;--prr-bg:#f5f3ec;--prr-panel:#faf8f2;--prr-text:#232522;--prr-muted:#555b50;--prr-edge:#cdd0c3;--prr-link:#9b361d;--prr-accent:#b54122;--prr-soft:#e9ebe2;--prr-good:#36553b;--prr-good-bg:#e0eadb;--prr-warn:#735019;--prr-warn-bg:#f2e8d1;--prr-bad:#8e3829;--prr-bad-bg:#f4e2db}
.prr-dialog::backdrop{background:#2426209b}
@media(prefers-color-scheme:dark){:is(.prr-dialog,.prr-page){--prr-bg:#242721;--prr-panel:#2a2e26;--prr-text:#f1eee3;--prr-muted:#c0c3b6;--prr-edge:#525649;--prr-link:#ffa883;--prr-accent:#f38d64;--prr-soft:#34392e;--prr-good:#cee0bb;--prr-good-bg:#334335;--prr-warn:#f0d09b;--prr-warn-bg:#453b29;--prr-bad:#fec0ac;--prr-bad-bg:#51362e}}
:is(.prr-dialog,.prr-page) *{box-sizing:border-box}
.prr-head{padding:20px 27px 0}
.prr-headrow,.prr-section-title,.prr-itemtop,.prr-tools,.prr-links,.prr-tags{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.prr-headrow,.prr-section-title{justify-content:space-between}
.prr-headrow{padding-bottom:13px;border-bottom:1px solid var(--prr-edge)}
.prr-kicker{font:700 11px var(--prr-mono);letter-spacing:.11em;color:var(--prr-muted);white-space:nowrap}
.prr-kicker:before{content:'';display:inline-block;width:7px;height:7px;margin-right:8px;background:var(--prr-accent);vertical-align:1px}
.prr-intro{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:16px;padding:21px 0 16px}
.prr-title{margin:0;font-size:clamp(25px,5vw,45px);line-height:1.1;letter-spacing:-.05em;font-weight:850;overflow-wrap:anywhere}
.prr-title:after{content:'.';color:var(--prr-accent);margin-left:.1em}
.prr-byline{font:12px/1.5 var(--prr-mono);color:var(--prr-muted);margin:9px 0 0;overflow-wrap:anywhere}
.prr-orbit{width:100px;height:59px;color:var(--prr-muted)}
.prr-orbit .prr-orbit-accent{stroke:var(--prr-accent)}
.prr-button{border:1px solid var(--prr-edge);background:transparent;color:var(--prr-text);font:650 12px/1.25 system-ui,sans-serif;border-radius:3px;padding:7px 10px;cursor:pointer}
.prr-button:hover{background:var(--prr-soft);border-color:var(--prr-muted)}
.prr-button.primary{background:var(--prr-text);color:var(--prr-bg);border-color:var(--prr-text)}
.prr-button:focus-visible,:is(.prr-dialog,.prr-page) a:focus-visible,:is(.prr-dialog,.prr-page) summary:focus-visible{outline:2px solid var(--prr-accent);outline-offset:3px}
.prr-main{padding:0 27px 23px}
.prr-counts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:0 0 13px;border:1px solid var(--prr-edge);background:var(--prr-panel)}
.prr-stat{padding:12px 14px;position:relative}.prr-stat+.prr-stat{border-left:1px solid var(--prr-edge)}
.prr-stat:first-child{background:var(--prr-soft)}.prr-stat:first-child .prr-num{color:var(--prr-link)}
.prr-num{display:block;font:700 clamp(23px,4vw,36px)/1.05 var(--prr-mono);letter-spacing:-.05em;font-variant-numeric:tabular-nums}
.prr-label,.prr-minor,.prr-note{font-size:12px;color:var(--prr-muted)}
.prr-warning{padding:8px 11px;border-left:3px solid var(--prr-accent);background:var(--prr-warn-bg);color:var(--prr-warn);margin-bottom:8px;overflow-wrap:anywhere}
.prr-group{margin:16px 0 0}.prr-section-title{margin:0;padding:6px 0;border-bottom:1px solid var(--prr-edge);font-size:14px;font-weight:760}
.prr-section-id{font:600 11px var(--prr-mono);color:var(--prr-link);margin-right:8px}
.prr-bubble{font:11px var(--prr-mono);color:var(--prr-muted)}
.prr-item{padding:9px 0 9px 13px;border-bottom:1px solid var(--prr-edge);overflow-wrap:anywhere;position:relative}
.prr-item[data-state=attention]:before{content:'';position:absolute;left:0;top:15px;height:5px;width:5px;background:var(--prr-accent)}
:is(.prr-dialog,.prr-page) a{color:var(--prr-link);text-decoration:underline;text-underline-offset:3px}:is(.prr-dialog,.prr-page) a:hover{text-decoration-thickness:2px}
.prr-repo{font:700 12px/1.35 var(--prr-mono)}.prr-itemtitle{margin:3px 0 5px;font-weight:550}.prr-note{margin:5px 0 0;overflow-wrap:anywhere}
.prr-chip{background:var(--prr-soft);color:var(--prr-text);border-radius:3px;padding:2px 6px;font-size:11px;font-weight:680}
.prr-chip[data-tone=good]{background:var(--prr-good-bg);color:var(--prr-good)}.prr-chip[data-tone=warn]{background:var(--prr-warn-bg);color:var(--prr-warn)}.prr-chip[data-tone=bad]{background:var(--prr-bad-bg);color:var(--prr-bad)}
.prr-links{font-size:12px;margin-top:5px}.prr-raw{margin:15px 0 0;color:var(--prr-muted)}.prr-raw summary{cursor:pointer}.prr-raw textarea{width:100%;min-height:12em;margin-top:8px;background:var(--prr-panel);color:var(--prr-text);border:1px solid var(--prr-edge);border-radius:3px;padding:9px}
@media(max-width:540px){.prr-head{padding:13px 13px 0}.prr-main{padding:0 13px 14px}.prr-headrow{gap:6px}.prr-intro{gap:8px;padding:15px 0 12px}.prr-orbit{width:55px;height:auto}.prr-counts{grid-template-columns:repeat(2,minmax(0,1fr))}.prr-stat{padding:8px 12px}.prr-stat:nth-child(3){border-left:0}.prr-stat:nth-child(n+3){border-top:1px solid var(--prr-edge)}.prr-dialog{max-height:92vh}}
.prr-page{width:100%;height:100%;max-height:none;overflow:auto;border:0;border-radius:0;box-shadow:none}
.prr-frame{--prr-inset:clamp(12px,3.5%,30px);width:min(100%,70rem);margin-inline:auto;padding:21px var(--prr-inset) 24px}
.prr-page .prr-main{padding:0}
.prr-compact-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px}
.prr-page .prr-title{font-size:clamp(24px,3vw,32px);line-height:1.15;letter-spacing:-.035em}
.prr-page .prr-byline{margin:4px 0 0}
.prr-account,.prr-form{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.prr-account-name{font:700 13px/1.35 var(--prr-mono);overflow-wrap:anywhere;color:var(--prr-text)}
.prr-account .prr-button,.prr-form .prr-button{min-height:34px}
.prr-form label{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0;color:var(--prr-text);font-size:12px;font-weight:750}
.prr-form input{min-width:0;width:clamp(7rem,26vw,13rem);max-width:100%;min-height:34px;border:1px solid var(--prr-muted);background:var(--prr-panel);color:var(--prr-text);padding:5px 8px;border-radius:4px;font:13px/1.3 var(--prr-mono)}
.prr-form input::placeholder{color:var(--prr-muted);opacity:1}
.prr-form input:focus-visible{outline:2px solid var(--prr-accent);outline-offset:2px}
.prr-page .prr-button:disabled{opacity:.65;cursor:default}
.prr-toolbar-status{margin:0 0 12px;overflow-wrap:anywhere}
.prr-inbox-tabs{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 12px;padding:0 0 4px;border-bottom:1px solid var(--prr-edge)}
.prr-inbox-tabs .prr-button{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:5px 8px;border-color:transparent;border-radius:4px}
.prr-inbox-tabs .prr-button[aria-pressed=true]{background:var(--prr-panel);border-color:var(--prr-edge);box-shadow:inset 0 -2px var(--prr-accent)}
.prr-tabcount{font:650 11px/1.2 var(--prr-mono);font-variant-numeric:tabular-nums;padding:2px 5px;border-radius:4px;background:var(--prr-soft);color:var(--prr-muted)}
.prr-tabcount[data-positive=true]{background:var(--prr-bad-bg);color:var(--prr-bad)}
.prr-inbox-head{padding:0 0 8px;margin:0 0 8px}
.prr-inbox-item{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.prr-inbox-item p{margin:4px 0;overflow-wrap:anywhere}.prr-inbox-chips{display:flex;flex-wrap:wrap;gap:5px}
.prr-empty{margin:10px 0 14px;padding:11px 13px;background:var(--prr-panel);border-inline-start:2px solid var(--prr-edge);overflow-wrap:anywhere}
.prr-page .prr-group{margin-top:12px}
.prr-report-tools{display:flex;align-items:center;gap:10px;justify-content:flex-end;margin:0 0 8px}
@media(max-width:540px){.prr-frame{padding-top:15px}.prr-compact-head{gap:8px}.prr-form label{width:100%}.prr-form input{flex:1}.prr-inbox-tabs{gap:2px}.prr-inbox-tabs .prr-button{padding-inline:6px}}
`;
    function tone(label) {
      if (/合并冲突|要求修改|失败/.test(label)) return 'bad';
      if (/通过|^已合并$/.test(label)) return 'good';
      if (/待核实|未核实|等待|过期|审批|Draft|未启动|需/.test(label)) return 'warn';
      return 'neutral';
    }
    function anchor(label, href, props = {}) {
      return h('a', { ...props, href, target: '_blank', rel: 'noreferrer noopener' }, label);
    }
    function chip(label) {
      return h('span', { key: label, className: 'prr-chip', 'data-tone': tone(label) }, label);
    }
    function OrbitMark() {
      return h('svg', { className: 'prr-orbit', viewBox: '0 0 106 60', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M2 30H104M53 3V57', stroke: 'currentColor', opacity: .35, strokeDasharray: '2 4' }),
        h('ellipse', { cx: 53, cy: 30, rx: 45, ry: 15, transform: 'rotate(-24 53 30)', stroke: 'currentColor', opacity: .65 }),
        h('ellipse', { cx: 53, cy: 30, rx: 43, ry: 15, transform: 'rotate(24 53 30)', className: 'prr-orbit-accent' }),
        h('circle', { cx: 53, cy: 30, r: 4, className: 'prr-orbit-accent' }),
        h('path', { d: 'M82 42h6v6h-6z', fill: 'currentColor' }));
    }
    function renderItem(item, attention) {
      const tags = [...new Set(item.tags.filter(tag => tag !== '详情未核实'))];
      if (item.partial) tags.push('待核实');
      return h('li', { key: item.url, className: 'prr-item', 'data-state': attention ? 'attention' : undefined },
        h('div', { className: 'prr-itemtop' }, anchor(item.label, item.url, { className: 'prr-repo' }),
          item.date && h('time', { className: 'prr-minor' }, item.date)),
        item.title && h('p', { className: 'prr-itemtitle' }, item.title),
        tags.length > 0 && h('div', { className: 'prr-tags' }, ...tags.map(chip)),
        item.links.length > 0 && h('div', { className: 'prr-links' }, ...item.links.map(([label, href]) => anchor(label, href, { key: href }))),
        item.notes.length > 0 && h('p', { className: 'prr-note' }, item.notes.join('；')));
    }
    const waitingGroups = ['等待、通过或待核实', '开放 PR（未检查详情）'];
    function ReportBody(current, copied, view = 'all', parsed, compact = false) {
      const data = parsed ?? (current.kind === 'success' ? parseReport(current.text) : null);
      const summary = data?.login ? [
        ['公开 PR', data.stats[3]], ['开放', data.stats[0]], ['已合并', data.stats[1]], ['关闭未合并', data.stats[2]],
      ] : [];
      return h('main', { className: 'prr-main' },
            h('div', { role: 'status', className: 'prr-minor' }, copied),
            summary.length > 0 && view === 'all' && h('div', { className: 'prr-counts', 'aria-label': 'PR 统计' },
              ...summary.map(([label, n]) => h('div', { key: label, className: 'prr-stat' },
                h('strong', { className: 'prr-num' }, n ?? '—'), h('span', { className: 'prr-label' }, label)))),
            ...((data?.warnings ?? []).map(warning => h('div', { className: 'prr-warning', key: 'warning:' + (partialWarning.test(warning) ? 'partial-details' : warning) }, '⚠ ', warning))),
            current.kind === 'error' && h('p', { className: 'prr-warning', role: 'alert' }, current.text),
            ...(data?.groups ?? []).filter(group => view === 'all' || (view === 'attention' ? group.title === '需要处理' : waitingGroups.includes(group.title))).map((group, i) => h('section', { key: 'section:' + group.title, className: 'prr-group' },
              h('h3', { className: 'prr-section-title' },
                h('span', null, h('span', { className: 'prr-section-id', 'aria-hidden': true }, String(i + 1).padStart(2, '0')), group.title),
                h('span', { className: 'prr-bubble' }, group.items.length + ' 条')),
              group.items.length ? h('ul', { className: 'prr-block', style: { listStyle: 'none', margin: 0, padding: 0 } }, ...group.items.map(item => renderItem(item, group.title === '需要处理')))
                : h('div', { className: 'prr-block prr-item prr-minor' }, group.note === '无' ? '暂无记录' : group.note))),
            (!compact || view === 'all') && h('details', { className: 'prr-raw', open: data && !data.login ? true : undefined },
              h('summary', null, '查看 Markdown 原文'),
              h('textarea', { 'aria-label': '报告正文', readOnly: true, value: current.text })));
    }
    const panelId = 'github-pr-report-dashboard';
    const namePattern = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
    const inboxKey = 'dsh-github-pr-report:inbox:v1';
    const prKey = /^([a-z\d_.-]+\/[a-z\d_.-]+)#([1-9]\d*)$/i;
    const lookupKey = login => '@' + login.toLowerCase();
    const ciLabels = {
      failed: 'CI 作业失败', passed: '主 CI 通过', approval: '主 CI 等待审批', running: '主 CI 已排队或在运行',
    };
    const stateLabels = { merged: '已合并', closed: '已关闭（未合并）', open: '重新开放' };
    function loadInbox() {
      try {
        const value = JSON.parse(localStorage.getItem(inboxKey));
        if (value && value.accounts && typeof value.accounts === 'object') return value;
      } catch {}
      return { login: '', accounts: {} };
    }
    function saveInbox(value) {
      try { localStorage.setItem(inboxKey, JSON.stringify(value)); return true; }
      catch { return false; }
    }
    function updateInbox(previous, observations, incomplete = false) {
      const seen = { ...previous?.seen };
      const unread = { ...previous?.unread };
      for (const row of observations.slice(0, 1000).reverse()) {
        if (!prKey.test(row?.id ?? '') || !Object.hasOwn(stateLabels, row.state)) continue;
        const old = Object.hasOwn(seen, row.id) ? seen[row.id] : undefined;
        const next = { ...old, state: row.state };
        for (const field of ['ci', 'conflict', 'review']) {
          if (Object.hasOwn(row, field)) next[field] = row[field];
        }
        const changes = { ...unread[row.id]?.changes };
        if (old && old.state !== next.state) {
          changes.state = stateLabels[next.state];
          if (next.state !== 'open') {
            delete changes.ci;
            delete changes.conflict;
            delete changes.review;
          }
        } else if (!old && previous && !incomplete && next.state === 'open') {
          changes.state = '新发现的开放 PR';
        }
        if (old && next.state === 'open') {
          // Missing or incomplete findings do not overwrite the last known value.
          if (old.ci && next.ci !== old.ci && Object.hasOwn(ciLabels, next.ci)) changes.ci = ciLabels[next.ci];
          if (typeof old.conflict === 'boolean' && old.conflict !== next.conflict) {
            changes.conflict = next.conflict ? '出现合并冲突' : '合并冲突已解除';
          }
          if (old.review !== undefined && next.review && old.review !== next.review) {
            changes.review = String(next.review).endsWith(':CHANGES_REQUESTED') ? '人工评审要求修改' : '人工评审有更新';
          }
        }
        if (Object.keys(changes).length && JSON.stringify(changes) !== JSON.stringify(unread[row.id]?.changes)) {
          delete unread[row.id];
          unread[row.id] = { title: String(row.title ?? '').slice(0, 180), changes };
        }
        delete seen[row.id];
        seen[row.id] = next;
      }
      return {
        seen: Object.fromEntries(Object.entries(seen).slice(-1050)),
        unread: Object.fromEntries(Object.entries(unread).slice(-100)),
      };
    }
    function InboxItems({ unread, onRead, onReadAll }) {
      const entries = Object.entries(unread ?? {}).reverse().filter(([id]) => prKey.test(id));
      return h('section', { className: 'prr-main', 'aria-label': 'PR 变化' },
        h('div', { className: 'prr-headrow prr-inbox-head' },
          h('strong', null, entries.length ? entries.length + ' 条 PR 有未读变化' : '没有未读变化'),
          entries.length > 0 && h('button', { type: 'button', className: 'prr-button', onClick: onReadAll }, '全部标为已读')),
        ...entries.map(([id, item]) => {
          const [, repo, number] = prKey.exec(id);
          return h('article', { key: id, className: 'prr-item prr-block prr-inbox-item' },
            h('div', null, anchor(id, 'https://github.com/' + repo + '/pull/' + number),
              h('p', null, item.title),
              h('div', { className: 'prr-inbox-chips' }, ...Object.values(item.changes).map(chip))),
            h('button', { type: 'button', className: 'prr-button', onClick: () => onRead(id), 'aria-label': '标为已读 ' + id }, '标为已读'));
        }));
    }

    function SidebarMark({ size = 16 } = {}) {
      return h('svg', { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, 'aria-hidden': true },
        h('circle', { cx: 5.5, cy: 4.5, r: 1.75 }), h('circle', { cx: 5.5, cy: 15.5, r: 1.75 }),
        h('circle', { cx: 14.5, cy: 15.5, r: 1.75 }),
        h('path', { d: 'M5.5 6.3v7.4M14.5 13.75V8a3.5 3.5 0 0 0-3.5-3.5h-1m2-2-2 2 2 2', strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }
    function ReportPanel() {
      const [saved, setSaved] = useState(loadInbox);
      const [login, setLogin] = useState(() => namePattern.test(saved.login ?? '') ? saved.login : '');
      const [editing, setEditing] = useState(() => !namePattern.test(saved.login ?? ''));
      const [current, setCurrent] = useState(null);
      const [busy, setBusy] = useState('');
      const [notice, setNotice] = useState('');
      const [tab, setTab] = useState('inbox');
      const [copied, setCopied] = useState('');
      const ref = useRef(null);
      const active = useRef(null);
      const editField = useRef(null);
      const editButton = useRef(null);
      const focusAfter = useRef(null);
      const value = login.trim();
      const account = saved.accounts?.[lookupKey(value)];
      const unread = account?.unread ?? {};
      const unreadCount = Object.keys(unread).length;
      const fresh = current?.login?.toLowerCase() === value.toLowerCase() ? current : null;
      const report = fresh || (typeof account?.report === 'string' && account.report.length <= 64_000
        ? { kind: 'success', text: account.report, login: value } : null);
      const data = report ? parseReport(report.text) : null;
      const needsAction = data ? data.groups.find(group => group.title === '需要处理')?.items.length ?? 0 : null;
      const waiting = data ? data.groups.filter(group => waitingGroups.includes(group.title))
        .reduce((total, group) => total + group.items.length, 0) : null;
      const showActionPreview = tab === 'inbox' && !unreadCount && needsAction > 0;
      useEffect(() => () => { active.current?.abort(); active.current = null; }, []);
      useEffect(() => {
        if (focusAfter.current === 'field' && editing) editField.current?.focus();
        if (focusAfter.current === 'button' && !editing) editButton.current?.focus();
        focusAfter.current = null;
      }, [editing]);
      function finishEditing() {
        if (editing) focusAfter.current = 'button';
        setEditing(false);
      }
      function persist(accountLogin, inbox) {
        const key = lookupKey(accountLogin);
        const accounts = { ...saved.accounts };
        if (inbox) {
          delete accounts[key];
          accounts[key] = inbox;
        }
        const next = { login: accountLogin, accounts: Object.fromEntries(Object.entries(accounts).slice(-6)) };
        setSaved(next);
        return saveInbox(next);
      }
      function markRead(id) {
        if (!account || !namePattern.test(value)) return;
        const items = id ? { ...unread } : {};
        if (id) delete items[id];
        if (!persist(value, { ...account, unread: items })) setNotice('浏览器无法保存记录，本次页面内仍可使用。');
      }
      async function request(action) {
        if (active.current) return;
        if (action === 'scan' && !namePattern.test(value)) { setNotice('请输入有效的 GitHub 用户名。'); return; }
        const controller = new AbortController();
        active.current = controller;
        setBusy(action);
        setNotice('');
        setCopied('');
        try {
          const outcome = await fetch(new URL('./api/dsh-github-pr-report/' + action, document.baseURI), {
            method: 'POST', credentials: 'same-origin', redirect: 'error',
            headers: { 'content-type': 'application/json', 'x-dsh-pr-report': '1' },
            body: JSON.stringify(action === 'scan' ? { login: value } : {}), signal: controller.signal,
          });
          const data = await outcome.json().catch(() => ({}));
          if (controller.signal.aborted) return;
          if (!outcome.ok) throw Error(data.error || '无法连接服务，请确认插件已启用。');
          if (action === 'account') {
            if (!namePattern.test(data.login ?? '')) throw Error('gh 未返回有效的 GitHub 用户名。');
            setLogin(data.login);
            finishEditing();
            setTab('inbox');
            setNotice(persist(data.login) ? '已识别 @' + data.login + '。点击刷新读取公开 PR。' : '已识别账号，但浏览器无法保存。');
            return;
          }
          if (typeof data.report !== 'string') throw Error('插件未返回有效报告。');
          setCurrent({ kind: 'success', text: data.report, login: value });
          finishEditing();
          if (!Array.isArray(data.observations)) {
            persist(value, { ...account, report: data.report.length <= 64_000 ? data.report : undefined });
            setTab('all');
            setNotice('这次只返回了旧版报告，未更新收件箱。');
            return;
          }
          const previous = account?.seen ? account : null;
          const next = updateInbox(previous, data.observations, data.searchIncomplete === true);
          if (!persist(value, { ...next, report: data.report.length <= 64_000 ? data.report : undefined })) setNotice('浏览器无法保存记录，本次页面内仍可使用。');
          else if (data.incomplete) setNotice('部分结果待核实；未读记录和上次已知状态会保留。');
          else if (!previous) setNotice('首次刷新已建立对照。下次刷新才会显示变化。');
        } catch (error) {
          if (!controller.signal.aborted) setNotice(error.message);
        } finally {
          if (active.current === controller) { active.current = null; setBusy(''); }
        }
      }
      async function copyReport() {
        try { await navigator.clipboard.writeText(report.text); setCopied('已复制'); }
        catch {
          const details = ref.current?.querySelector('details');
          if (details) details.open = true;
          const field = details?.querySelector('textarea');
          field?.focus(); field?.select(); setCopied('已选中，请手动复制');
        }
      }
      const status = busy === 'scan' ? '正在读取 GitHub，保留上次结果。' : notice;
      const scannedAt = data?.time ? new Date(data.time).toLocaleString('zh-CN') : '';
      return h('div', { ref, className: 'prr-page' },
        h('style', null, css),
        h('div', { className: 'prr-frame' },
          h('header', { className: 'prr-compact-head' },
            h('div', null, h('h1', { className: 'prr-title' }, 'GitHub PR 收件箱'),
              h('p', { className: 'prr-byline' }, '公开数据 · 只读 · 不调用模型')),
            editing
              ? h('form', { className: 'prr-form', onSubmit: event => { event.preventDefault(); void request('scan'); } },
                h('label', null, 'GitHub 用户名', h('input', {
                  ref: editField, value: login, disabled: !!busy, autoComplete: 'off', spellCheck: false, maxLength: 39,
                  placeholder: '例如 octocat',
                  onChange: (event) => { setLogin(event.target.value); setNotice(''); setTab('inbox'); },
                })),
                h('button', { className: 'prr-button primary', type: 'submit', disabled: !!busy || !value }, busy === 'scan' ? '扫描中…' : '刷新'),
                h('button', { className: 'prr-button', type: 'button', disabled: !!busy, onClick: () => request('account') }, busy === 'account' ? '识别中…' : '从 gh 识别'),
                namePattern.test(saved.login ?? '') && h('button', { className: 'prr-button', type: 'button', disabled: !!busy,
                  onClick: () => { setLogin(saved.login); setNotice(''); finishEditing(); } }, '取消'))
              : h('div', { className: 'prr-account', 'aria-label': '当前 GitHub 账号' },
                h('span', { className: 'prr-account-name' }, '@' + value),
                h('button', { className: 'prr-button', type: 'button', disabled: !!busy,
                  ref: editButton, onClick: () => { focusAfter.current = 'field'; setEditing(true); } }, '切换账号'),
                h('button', { className: 'prr-button primary', type: 'button', disabled: !!busy,
                  onClick: () => request('scan') }, busy === 'scan' ? '扫描中…' : '刷新'))),
          h('p', { role: 'status', className: 'prr-minor prr-toolbar-status', hidden: !status && !scannedAt },
            [status, scannedAt && '上次刷新：' + scannedAt].filter(Boolean).join(' · ')),
          h('nav', { className: 'prr-inbox-tabs', 'aria-label': '报告视图' },
            ...[['inbox', '未读', unreadCount], ['attention', '待处理', needsAction], ['waiting', '等待 / 待核实', waiting], ['all', '完整报告', null]]
              .map(([id, label, count]) => h('button', { key: id, type: 'button', className: 'prr-button',
                'aria-pressed': tab === id, onClick: () => setTab(id) }, label,
              id !== 'all' && h('span', { className: 'prr-tabcount', 'data-positive': id !== 'waiting' && count > 0 }, count ?? '—')))),
          tab === 'inbox' && unreadCount > 0 && InboxItems({ unread, onRead: markRead, onReadAll: () => markRead() }),
          tab === 'inbox' && unreadCount === 0 && h('p', { className: 'prr-minor prr-empty' }, showActionPreview
            ? '没有未读变化。下面是上次扫描发现的待处理项。'
            : report ? '没有未读变化，可以切到「等待 / 待核实」或「完整报告」查看进度。' : '还没有扫描记录。选择账号并点击「刷新」开始。'),
          tab === 'all' && report && h('div', { className: 'prr-report-tools' },
            h('button', { className: 'prr-button', type: 'button', onClick: copyReport }, '复制 Markdown')),
          report && (tab !== 'inbox' || showActionPreview)
            ? ReportBody(report, copied, showActionPreview ? 'attention' : tab, data, true)
            : tab !== 'inbox' && h('p', { className: 'prr-minor prr-empty' }, '点刷新获取当前账号的报告。')));

    }

    function apply(ctx) {
      let result = null;
      const listeners = new Set();
      function show(next) { result = next; for (const listener of listeners) listener(); }
      function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
      function ResultDialog() {
        const current = useSyncExternalStore(subscribe, () => result);
        const ref = useRef(null);
        const [copied, setCopied] = useState('');
        useEffect(() => {
          setCopied('');
          const dialog = ref.current;
          if (current && dialog && !dialog.open) dialog.showModal();
        }, [current]);
        if (!current) return null;
        const data = current.kind === 'success' ? parseReport(current.text) : null;
        const localTime = data?.time ? new Date(data.time).toLocaleString('zh-CN', { hour12: false }) : '';
        return h('dialog', { ref, className: 'prr-dialog', onClose: () => show(null), 'aria-labelledby': titleId },
          h('style', null, css),
          h('header', { className: 'prr-head' },
            h('div', { className: 'prr-headrow' },
              h('span', { className: 'prr-kicker' }, 'GITHUB / PR DIGEST'),
              h('div', { className: 'prr-tools' },
                h('button', { className: 'prr-button primary', type: 'button', onClick: async () => {
                  try { await navigator.clipboard.writeText(current.text); setCopied('已复制'); }
                  catch {
                    const details = ref.current?.querySelector('details');
                    if (details) details.open = true;
                    const field = details?.querySelector('textarea');
                    field?.focus(); field?.select(); setCopied('已选中，请手动复制');
                  }
                } }, '复制 Markdown'),
                h('button', { className: 'prr-button', type: 'button', onClick: () => ref.current?.close() }, '关闭'))),
            h('div', { className: 'prr-intro' },
              h('div', null,
                h('h2', { id: titleId, className: 'prr-title' }, data ? 'GitHub PR 报告' : 'GitHub PR 报告未完成'),
                h('p', { className: 'prr-byline' }, [data?.login && '@' + data.login, '公开数据 · 只读', localTime && '更新于 ' + localTime].filter(Boolean).join('　|　'))),
              h(OrbitMark))),
          ReportBody(current, copied));
      }
      ctx.slots.inject('main', () => {
        ctx.slots.register({ name: 'main', key: panelId }, ReportPanel);
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: panelId, order: 60, label: () => 'GitHub PR 看板',
        }, SidebarMark));
      });
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: name, label: () => 'GitHub PR 报告' }, ResultDialog));
      ctx.on('command/executed', (_sessionId, command, outcome) => {
        if (command === 'github-pr-report' && ['success', 'error'].includes(outcome?.kind) && typeof outcome.text === 'string') {
          show({ kind: outcome.kind, text: outcome.text });
        }
      });
    }
    return { name, inject: ['slots'], apply, parseReport, updateInbox };
  },
});
