import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('shipped DSH client opens the shell overlay only for its own command', () => {
  let runtime;
  let resultRender;
  const slots = [];
  let executed;
  let opened = 0;
  const fakeReact = {
    createElement(tag, props, ...children) {
      if (tag === 'dialog') props.ref.current = { open: false, showModal() { opened++; } };
      return { tag, props, children };
    },
    useEffect(callback) { effects.push(callback); },
    useRef() { return { current: null }; },
    useState(initial) { return [initial, () => {}]; },
    useSyncExternalStore(_subscribe, snapshot) { return snapshot(); },
  };
  const effects = [];
  const window = { __ModuleLoader__: { load({ id, factory }) {
    assert.equal(id, 'dsh-github-pr-report');
    runtime = factory(id => { assert.equal(id, 'react'); return fakeReact; });
  } } };
  runInNewContext(readFileSync(new URL('../client/client.js', import.meta.url), 'utf8'), { window });
  runtime.apply({
    on(name, handler) { assert.equal(name, 'command/executed'); executed = handler; },
    slots: {
      inject(name, next) { assert.ok(['main', 'sidebar.panellist', 'shell.overlay'].includes(name)); next(); },
      register(opts, render) { slots.push(opts); if (opts.name === 'shell.overlay') resultRender = render; },
    },
  });
  assert.equal(slots.find(slot => slot.name === 'main').key, slots.find(slot => slot.name === 'sidebar.panellist').id);
  function render() {
    const tree = resultRender();
    for (const effect of effects.splice(0)) effect();
    return tree;
  }
  executed('blank', 'find-plugin', { kind: 'success', text: 'unrelated' });
  assert.equal(render(), null);
  executed('blank', 'github-pr-report', { kind: 'success', text: '<img src=x> report' });
  const dialog = render();
  assert.equal(dialog.tag, 'dialog');
  assert.equal(opened, 1);
  const walk = n => [n, ...((n && typeof n === 'object' ? n.children : []) ?? []).flatMap(walk)];
  assert.equal(walk(dialog).find(n => n?.tag === 'textarea').props.value, '<img src=x> report');
  dialog.props.onClose();
  assert.equal(render(), null);
  executed('blank', 'github-pr-report', { kind: 'error', text: 'Usage' });
  const mixedTitle=walk(render()).find(n => n?.tag === 'h2');
  const textContent=n=>typeof n==='string'?n:(n?.children??[]).map(textContent).join('');
  assert.equal(textContent(mixedTitle), 'GitHub PR 报告未完成');
  assert.equal(walk(mixedTitle).filter(n=>n?.props?.className==='prr-heading-latin').map(textContent).join(''), 'GitHub PR');
  const parsed = runtime.parseReport(`# GitHub PR 报告：@demo
生成时间（UTC）：2026-12-09T09:00:00.000Z
公开 PR 搜索：开放 **2**，已合并 **0**，关闭未合并 **0**；已发现 2 条。
⚠️ 存在待核验详情
## 需要处理
- [safe/repo#1](https://github.com/safe/repo/pull/1) fix: &#60;b&#62;标题：Draft；合并冲突；[主 CI 通过](https://github.com/safe/repo/actions/runs/456)；[ClawSweeper 评审](https://github.com/safe/repo/pull/1#issuecomment-99)
## 等待、通过或待核实
- [safe/other#2](https://github.com/safe/other/pull/2) unavailable：详情未核实；未完整核实：触发 GitHub API 限额
- [evil](https://github.com.evil.test/safe/other/pull/2) invalid`);
  assert.equal(parsed.stats.join(','), '2,0,0,2');
  assert.equal(parsed.groups[0].items[0].title, 'fix: <b>标题');
  assert.equal(parsed.groups[0].items[0].links.length, 2);
  assert.ok(parsed.groups[0].items[0].tags.includes('合并冲突'));
  assert.equal(parsed.groups[1].items.length, 1);
  assert.ok(parsed.groups[1].items[0].partial);
  const incomplete = '条开放 PR 的详情未完整核实，不代表没有阻塞。';
  const limited = '触发 GitHub API 限额，预计 2026-12-16T02:34:01.000Z（UTC）恢复';
  const otherLimit = '触发 GitHub API 限额，请稍后重试';
  const cached = `# GitHub PR 报告：@demo
⚠️ 3 ${incomplete}
⚠️ 搜索结果不完整
⚠️ 3 ${incomplete}
⚠️ 5 ${incomplete}
⚠️ 搜索结果不完整
## 等待、通过或待核实
- [safe/other#2](https://github.com/safe/other/pull/2) unavailable：详情未核实；合并状态待计算；未完整核实：评论：${limited}、人工评审：${limited}、CI 作业：${otherLimit}、CI：GitHub API 返回 HTTP 500`;
  const compact = runtime.parseReport(cached);
  assert.deepEqual([...compact.warnings], ['5 ' + incomplete, '搜索结果不完整']);
  assert.deepEqual([...compact.groups[0].items[0].notes], ['合并状态待计算',
    '未完整核实：CI：GitHub API 返回 HTTP 500；评论、人工评审：' + limited + '；CI 作业：' + otherLimit]);
  assert.equal(compact.groups[0].items[0].partial, true);
  executed('blank', 'github-pr-report', { kind: 'success', text: cached });
  const compactDialog = walk(render());
  assert.equal(compactDialog.filter(node => node?.props?.className === 'prr-warning').length, 2);
  const main = compactDialog.find(node => node?.tag === 'main');
  const keys = main.children.map(node => node?.props?.key).filter(key => key !== undefined);
  assert.equal(new Set(keys).size, keys.length, 'warning and PR section sibling keys must be unique');
  assert.equal(compactDialog.find(node => node?.tag === 'textarea').props.value, cached);

});

test('inbox panel is compact after remembering an account and shows cached action items without fetching', () => {
  const report = [
    '# GitHub PR 报告：@demo',
    '生成时间（UTC）：2026-12-09T09:00:00.000Z',
    '公开 PR 搜索：开放 **2**，已合并 **0**，关闭未合并 **0**；已发现 2 条。',
    '## 需要处理',
    '- [safe/repo#1](https://github.com/safe/repo/pull/1) Fix cache：合并冲突；主 CI 等待审批',
    '## 等待、通过或待核实',
    '- [safe/else#2](https://github.com/safe/else/pull/2) Fix docs',
  ].join('\n');
  const stored = { login: 'demo', accounts: { '@demo': { seen: {}, unread: {}, report } } };
  let cursor = 0;
  let panel;
  let writes = 0;
  const state = [];
  const fakeReact = {
    createElement(tag, props, ...children) { return { tag, props, children }; },
    useEffect() {},
    useRef() { return { current: null }; },
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [state[index], next => { state[index] = next; }];
    },
  };
  const context = {
    window: { __ModuleLoader__: { load({ factory }) {
      factory(() => fakeReact).apply({
        on() {},
        slots: { inject(_name, cb) { cb(); }, register(opts, render) { if (opts.name === 'main') panel = render; } },
      });
    } } },
    localStorage: { getItem() { return JSON.stringify(stored); }, setItem() { writes++; } },
    fetch() { assert.fail('Opening, switching views, typing or cancelling must not fetch.'); },
  };
  runInNewContext(readFileSync(new URL('../client/client.js', import.meta.url), 'utf8'), context);
  const walk = node => [node, ...(node?.children ?? []).flatMap(walk)];
  const name = node => node?.children?.[0];
  const draw = () => { cursor = 0; return walk(panel()); };
  const button = (tree, label) => tree.find(node => node?.tag === 'button' && name(node) === label);
  let view = draw();
  assert.ok(button(view, '切换账号'));
  assert.equal(button(view, '从 gh 识别'), undefined);
  assert.equal(name(button(view, '待处理').children[1]), 1);
  assert.equal(name(button(view, '等待 / 待核实').children[1]), 1);
  assert.ok(view.some(node => node?.props?.href === 'https://github.com/safe/repo/pull/1'));
  assert.ok(!view.some(node => node?.props?.href === 'https://github.com/safe/else/pull/2'));
  assert.ok(view.some(node => String(name(node)).includes('上次刷新：')));
  button(view, '等待 / 待核实').props.onClick();
  view = draw();
  assert.equal(button(view, '等待 / 待核实').props['aria-pressed'], true);
  assert.ok(view.some(node => node?.props?.href === 'https://github.com/safe/else/pull/2'));

  button(view, '切换账号').props.onClick();
  view = draw();
  assert.ok(button(view, '从 gh 识别'));
  const field = view.find(n => n?.tag === 'input');
  assert.equal(field.props.value, 'demo');
  field.props.onChange({ target: { value: 'another' } });
  view = draw();
  assert.ok(!view.some(node => node?.props?.href));
  button(view, '取消').props.onClick();
  view = draw();
  assert.ok(view.some(node => name(node) === '@demo'));
  assert.ok(view.some(node => node?.props?.href === 'https://github.com/safe/repo/pull/1'));
  assert.equal(writes, 0);
  assert.ok(view.some(node => node?.props?.className === 'prr-title prr-brand' && name(node) === '尺素'));
  const footer = view.find(node => node?.props?.className === 'prr-work-foot');
  assert.ok(footer.children.some(node => node?.tag === 'img' && node?.props?.className?.includes('prr-ink-footer')), 'landscape is nested in footer');
  button(view, 'EN').props.onClick();
  view = draw();
  assert.ok(view.some(node => node?.props?.className === 'prr-title prr-brand' && name(node) === 'Silkletter'));
  assert.ok(button(view, 'Repositories'));
  button(view, '中').props.onClick();
  view = draw();
  assert.ok(view.some(node => node?.props?.className === 'prr-title prr-brand' && name(node) === '尺素'));
});

test('sidebar refresh keeps unread through partial/error responses and persists a cooldown across reopening', async () => {
  const id = 'safe/repo#1';
  const t1 = '2026-12-21T01:00:00Z', t2 = '2026-12-22T01:00:00Z';
  const raw = '# GitHub PR 报告：@demo\n生成时间（UTC）：' + t1 +
    '\n## 需要处理\n- [safe/repo#1](https://github.com/safe/repo/pull/1) Fix cache：CI 作业失败';
  let stored = { login: 'demo', accounts: { '@demo': { report: raw, checkedAt: t1,
    seen: { [id]: { state: 'open', ci: 'failed', conflict: false, review: null,
      verifiedAt: { ci: t1, conflict: t1, review: t1 } } },
    unread: { [id]: { title: 'Fix cache', changes: { ci: 'CI 作业失败' } } } } } };
  let calls = 0;
  const retryAt = Date.now() + 60_000;
  function mount() {
    let cursor = 0, panel;
    const state = [];
    const fakeReact = {
      createElement(tag, props, ...children) { return { tag, props, children }; },
      useEffect() {},
      useRef(initial) { const i = cursor++; return state[i] ??= { current: initial }; },
      useState(initial) {
        const i = cursor++;
        if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial;
        return [state[i], next => { state[i] = next; }];
      },
    };
    runInNewContext(readFileSync(new URL('../client/client.js', import.meta.url), 'utf8'), {
      window: { __ModuleLoader__: { load({factory}) {
        factory(()=>fakeReact).apply({on(){}, slots:{inject(_n, cb){cb();},register(o,r){if(o.name==='main') panel=r;}}});
      } } },
      localStorage: {getItem(){return JSON.stringify(stored);},setItem(_k,v){stored=JSON.parse(v);}},
      document: {baseURI:'http://localhost/'}, URL, AbortController,
      fetch: async () => ++calls === 1
        ? new Response(JSON.stringify({report:raw.replace(t1,t2),checkedAt:t2,incomplete:true,searchIncomplete:false,
          observations:[{id,title:'Fix cache',state:'open',conflict:false,verified:{ci:false,conflict:true,review:false}}]}))
        : new Response(JSON.stringify({error:'触发 GitHub API 限额',retryAt}), {status:429}),
    });
    const walk = node => [node,...(node?.children ?? []).flatMap(walk)];
    const draw = () => {cursor=0;return walk(panel());};
    const button = (r,name)=>r.find(x=>x?.tag==='button'&&x.children[0]===name);
    return { draw, button };
  }
  let view = mount();
  await view.button(view.draw(),'刷新').props.onClick();
  assert.equal(stored.accounts['@demo'].unread[id].changes.ci,'CI 作业失败');
  let row = view.draw().find(n=>n?.props?.['aria-label']==='分项核验时间');
  assert.equal(row.children.find(n=>n?.tag==='dt'&&n.children[0]==='CI')?.children[0],'CI');
  assert.ok(row.children[row.children.findIndex(n=>n?.tag==='dt'&&n.children[0]==='CI')+1].children[0].startsWith('本次未核实'));
  assert.equal(row.children.find(n=>n?.tag==='dt'&&n.children[0]==='合并状态')?.children[0],'合并状态');
  assert.ok(row.children[row.children.findIndex(n=>n?.tag==='dt'&&n.children[0]==='合并状态')+1].children[0].startsWith('已核实'));
  await view.button(view.draw(),'刷新').props.onClick();
  assert.equal(stored.retryAt,retryAt);
  assert.equal(stored.accounts['@demo'].stale,true);
  assert.equal(stored.accounts['@demo'].unread[id].changes.ci,'CI 作业失败');
  view = mount();
  const button = view.button(view.draw(),'刷新');
  assert.equal(button.props.disabled,true);
  await button.props.onClick();
  assert.equal(calls,2);
  row = view.draw().find(n=>n?.props?.['aria-label']==='分项核验时间');
  assert.equal(row.children.find(n=>n?.tag==='dt'&&n.children[0]==='合并状态')?.children[0],'合并状态');
  assert.ok(row.children[row.children.findIndex(n=>n?.tag==='dt'&&n.children[0]==='合并状态')+1].children[0].startsWith('本次未核实'));
});

test('Fork pagination uses the cached list; clamps pages and filters case-insensitively', () => {
  let runtime;
  runInNewContext(readFileSync(new URL('../client/client.js', import.meta.url),'utf8'),{window:{__ModuleLoader__:{load({factory}){runtime=factory(()=>({}));}}}});
  const rows=Array.from({length:36},(_,i)=>({repo:`demo/project-${i+1}`}));
  const p=runtime.pageForks(rows,'',1,6);
  assert.equal(p.total,36);assert.equal(p.pages,6);assert.equal(p.rows.length,6);assert.equal(p.start,1);assert.equal(p.end,6);
  assert.equal(runtime.pageForks(rows,'',2,6).rows[0].repo,'demo/project-7');
  assert.equal(runtime.pageForks(rows,'',99,6).page,6);
  const hit=runtime.pageForks(rows,'PROJECT-24',6,6);assert.equal(hit.page,1);assert.equal(hit.total,1);assert.equal(hit.rows[0].repo,'demo/project-24');
  const empty=runtime.pageForks(rows,'no-such-fork',9,12);assert.equal(empty.page,1);assert.equal(empty.rows.length,0);assert.equal(empty.start,0);assert.equal(empty.end,0);
  assert.equal(runtime.pageForks(rows,'',2,12).rows.length,12);
  assert.equal(runtime.pageForks(rows,'',-5,500).size,6);
  assert.equal(rows.length,36,'filter/pagination must not mutate the cached fork list');
});

test('active compare identity is per selected fork; list/local have distinct identities', () => {
  let runtime;
  runInNewContext(readFileSync(new URL('../client/client.js', import.meta.url),'utf8'),{window:{__ModuleLoader__:{load({factory}){runtime=factory(()=>({}));}}}});
  assert.equal(runtime.busyKey('compare','OpenClaw'),'compare:openclaw');
  assert.notEqual(runtime.busyKey('compare','OpenClaw'),runtime.busyKey('compare','OpenCode'));
  assert.equal(runtime.busyKey('list'),'list');assert.equal(runtime.busyKey('local'),'local');
});

 test('movable-type copy artwork is identical in source and bundled client', () => {
  const client = readFileSync(new URL('../client/client.js', import.meta.url), 'utf8');
  const embedded = client.match(/"copy":"data:image\/webp;base64,([^"]+)"/)[1];
  assert.deepEqual(Buffer.from(embedded, 'base64'), readFileSync(new URL('../client/art/copy.webp', import.meta.url)));
});

test('public-domain footer artwork is embedded exactly and cited', () => {
  const client = readFileSync(new URL('../client/client.js', import.meta.url), 'utf8');
  const embedded = client.match(/"footer-ferry":"data:image\/png;base64,([^"]+)"/)[1];
  assert.deepEqual(Buffer.from(embedded, 'base64'), readFileSync(new URL('../client/art/footer-ferry.png', import.meta.url)));
  for (const file of ['README.md', 'README.en.md']) assert.match(readFileSync(new URL('../'+file, import.meta.url), 'utf8'), /13\.100\.117/);
});
