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
  assert.equal(walk(render()).find(n => n?.tag === 'h2').children[0], 'GitHub PR 报告未完成');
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
});
