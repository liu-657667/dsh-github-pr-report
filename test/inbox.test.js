import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

let runtime;
runInNewContext(readFileSync(new URL('../client/client.js', import.meta.url), 'utf8'), {
  window: { __ModuleLoader__: { load: ({ factory }) => { runtime = factory(() => ({})); } } },
});
const refresh = (prev, rows, incomplete) => JSON.parse(JSON.stringify(runtime.updateInbox(prev, rows, incomplete)));
const id = 'example/project#7';
const row = { id, title: 'Public PR', state: 'open', ci: 'approval', conflict: false, review: null };

test('first scan establishes a baseline; an approved workflow, a conflict and a human review are separate changes', () => {
  const before = refresh(null, [row]);
  assert.deepEqual(before.unread, {});
  const next = refresh(before, [{ ...row, ci: 'running', conflict: true, review: '42:CHANGES_REQUESTED' }]);
  assert.deepEqual(next.unread[id].changes, {
    ci: '主 CI 已排队或在运行', conflict: '出现合并冲突', review: '人工评审要求修改',
  });
  const read = { ...next, unread: {} };
  assert.deepEqual(refresh(read, [{ ...row, ci: 'running', conflict: true, review: '42:CHANGES_REQUESTED' }]).unread, {});
});

test('a partial scan and missing rows preserve known CI, conflicts and unread data', () => {
  const old = refresh(null, [{ ...row, ci: 'failed', conflict: true }]);
  const withReview = refresh(old, [{ ...row, ci: 'failed', conflict: true, review: '43:COMMENTED' }]);
  const partial = refresh(withReview, [{ id, title: 'Public PR', state: 'open' }], true);
  assert.equal(partial.seen[id].ci, 'failed');
  assert.equal(partial.seen[id].conflict, true);
  assert.deepEqual(refresh(partial, [], true), partial);
  assert.deepEqual(refresh(partial, [{ ...row, ci: 'passed', review: '43:COMMENTED' }]).unread[id].changes, {
    review: '人工评审有更新', ci: '主 CI 通过', conflict: '合并冲突已解除',
  });
});

test('a terminal change replaces obsolete blockers and stays unread across refreshes', () => {
  const old = refresh(null, [row]);
  const failed = refresh(old, [{ ...row, ci: 'failed' }]);
  const merged = refresh(failed, [{ id, title: 'Public PR', state: 'merged' }]);
  assert.deepEqual(merged.unread[id].changes, { state: '已合并' });
  assert.deepEqual(refresh(merged, [{ id, title: 'Public PR', state: 'merged' }]), merged);
});

test('never interprets absence as closed and does not treat partially enumerated rows as new', () => {
  const old = refresh(null, [row]);
  const newRow = { ...row, id: 'example/other#8' };
  assert.deepEqual(refresh(old, [newRow], true).unread, {});
  assert.deepEqual(refresh(old, [newRow]).unread[newRow.id].changes, { state: '新发现的开放 PR' });
  assert.equal(refresh(old, [{ ...newRow, id: '__proto__' }]).seen[id].state, 'open');
});
