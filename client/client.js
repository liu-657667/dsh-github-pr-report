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
    function parseReport(raw) {
      const result = { login: '', stats: [], time: '', warnings: [], groups: [] };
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
        if (line.startsWith('⚠️ ')) { result.warnings.push(line.slice(3)); continue; }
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
        const notes = fields.filter(f => /^(未完整核实：|合并状态待计算)/.test(f));
        group.items.push({ date, label, url, title: entities(split < 0 ? rest : rest.slice(0, split)), tags, partial, notes, links });
      }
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
.prr-page .prr-head,.prr-page .prr-main,.prr-page .prr-form{max-width:66rem;margin-inline:auto}
.prr-form{padding:0 27px 14px}
.prr-lookup{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:12px;max-width:41rem;padding:15px 17px 16px;border:1px solid var(--prr-edge);border-inline-start:3px solid var(--prr-accent);border-radius:4px;background:var(--prr-soft)}
.prr-form label{display:grid;gap:7px;min-width:0;color:var(--prr-text);font-size:16px;font-weight:750;line-height:1.35}
.prr-form input{width:100%;min-width:0;min-height:46px;border:1px solid var(--prr-muted);background:var(--prr-panel);color:var(--prr-text);padding:10px 12px;border-radius:4px;font:16px/1.3 var(--prr-mono)}
.prr-form input::placeholder{color:var(--prr-muted);opacity:1}
.prr-form input:focus-visible{outline:2px solid var(--prr-accent);outline-offset:2px}
.prr-form .prr-button{min-height:46px;padding:9px 16px;font-size:14px}
.prr-form .prr-minor{display:block;margin-top:6px}
.prr-form .prr-button:disabled{opacity:.65;cursor:default}
@media(max-width:540px){.prr-form{padding-inline:13px}.prr-lookup{gap:9px;padding:12px}.prr-form .prr-button{padding-inline:10px}.prr-page{max-height:none}}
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
    function ReportBody(current, copied) {
      const data = current.kind === 'success' ? parseReport(current.text) : null;
      const summary = data?.login ? [
        ['公开 PR', data.stats[3]], ['开放', data.stats[0]], ['已合并', data.stats[1]], ['关闭未合并', data.stats[2]],
      ] : [];
      return h('main', { className: 'prr-main' },
            h('div', { role: 'status', className: 'prr-minor' }, copied),
            summary.length > 0 && h('div', { className: 'prr-counts', 'aria-label': 'PR 统计' },
              ...summary.map(([label, n]) => h('div', { key: label, className: 'prr-stat' },
                h('strong', { className: 'prr-num' }, n ?? '—'), h('span', { className: 'prr-label' }, label)))),
            ...((data?.warnings ?? []).map((warning, i) => h('div', { className: 'prr-warning', key: i }, '⚠ ', warning))),
            current.kind === 'error' && h('p', { className: 'prr-warning', role: 'alert' }, current.text),
            ...(data?.groups ?? []).map((group, i) => h('section', { key: i, className: 'prr-group' },
              h('h3', { className: 'prr-section-title' },
                h('span', null, h('span', { className: 'prr-section-id', 'aria-hidden': true }, String(i + 1).padStart(2, '0')), group.title),
                h('span', { className: 'prr-bubble' }, group.items.length + ' 条')),
              group.items.length ? h('ul', { className: 'prr-block', style: { listStyle: 'none', margin: 0, padding: 0 } }, ...group.items.map(item => renderItem(item, group.title === '需要处理')))
                : h('div', { className: 'prr-block prr-item prr-minor' }, group.note === '无' ? '暂无记录' : group.note))),
            h('details', { className: 'prr-raw', open: data && !data.login ? true : undefined },
              h('summary', null, '查看 Markdown 原文'),
              h('textarea', { 'aria-label': '报告正文', readOnly: true, value: current.text })));
    }
    const panelId = 'github-pr-report-dashboard';
    const namePattern = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
    function SidebarMark({ size = 16 } = {}) {
      return h('svg', { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, 'aria-hidden': true },
        h('circle', { cx: 5.5, cy: 4.5, r: 1.75 }), h('circle', { cx: 5.5, cy: 15.5, r: 1.75 }),
        h('circle', { cx: 14.5, cy: 15.5, r: 1.75 }),
        h('path', { d: 'M5.5 6.3v7.4M14.5 13.75V8a3.5 3.5 0 0 0-3.5-3.5h-1m2-2-2 2 2 2', strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }
    function ReportPanel() {
      const [login, setLogin] = useState('');
      const [current, setCurrent] = useState(null);
      const [busy, setBusy] = useState(false);
      const [copied, setCopied] = useState('');
      const ref = useRef(null);
      const active = useRef(null);
      useEffect(() => () => { active.current?.abort(); active.current = null; }, []);
      async function scan(event) {
        event.preventDefault();
        if (active.current) return;
        const value = login.trim();
        if (!namePattern.test(value)) { setCurrent({ kind: 'error', text: '请输入有效的 GitHub 用户名。' }); return; }
        const controller = new AbortController();
        active.current = controller;
        setBusy(true);
        setCopied('');
        try {
          const outcome = await fetch(new URL('./api/dsh-github-pr-report/scan', document.baseURI), {
            method: 'POST', credentials: 'same-origin', redirect: 'error',
            headers: { 'content-type': 'application/json', 'x-dsh-pr-report': '1' },
            body: JSON.stringify({ login: value }), signal: controller.signal,
          });
          const data = await outcome.json().catch(() => ({}));
          if (!outcome.ok || typeof data.report !== 'string') {
            throw Error(data.error || '无法连接扫描服务，请确认插件已启用。');
          }
          if (!controller.signal.aborted) setCurrent({ kind: 'success', text: data.report });
        } catch (error) {
          if (!controller.signal.aborted) setCurrent({ kind: 'error', text: error.message });
        } finally {
          if (active.current === controller) { active.current = null; setBusy(false); }
        }
      }
      async function copyReport() {
        try { await navigator.clipboard.writeText(current.text); setCopied('已复制'); }
        catch {
          const details = ref.current?.querySelector('details');
          if (details) details.open = true;
          const field = details?.querySelector('textarea');
          field?.focus(); field?.select(); setCopied('已选中，请手动复制');
        }
      }
      return h('div', { ref, className: 'prr-page' },
        h('style', null, css),
        h('header', { className: 'prr-head' },
          h('div', { className: 'prr-headrow' },
            h('span', { className: 'prr-kicker' }, 'GITHUB / PR DIGEST'),
            current?.kind === 'success' && h('button', { className: 'prr-button', type: 'button', onClick: copyReport }, '复制 Markdown')),
          h('div', { className: 'prr-intro' },
            h('div', null, h('h1', { className: 'prr-title' }, 'GitHub PR 看板'),
              h('p', { className: 'prr-byline' }, '公开数据 · 只读 · 不调用模型')),
            h(OrbitMark))),
        h('form', { className: 'prr-form', onSubmit: scan },
          h('div', { className: 'prr-lookup' }, h('label', null, 'GitHub 用户名', h('input', {
            value: login, onChange: (e) => setLogin(e.target.value), autoComplete: 'off', spellCheck: false, maxLength: 39, placeholder: '例如 octocat',
          })),
          h('button', { className: 'prr-button primary', type: 'submit', disabled: busy || !login.trim() }, busy ? '扫描中…' : '刷新')),
          busy && h('span', { role: 'status', className: 'prr-minor' }, '正在读取 GitHub，旧报告不会马上消失。')),
        current ? ReportBody(current, copied) : !busy && h('p', { className: 'prr-main prr-minor' }, '输入用户名后点刷新。打开看板或输入文字不会发出请求。'));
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
    return { name, inject: ['slots'], apply, parseReport };
  },
});
