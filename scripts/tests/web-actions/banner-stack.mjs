// 【迁移】banner.js 层栈状态机纯函数直测（自 scripts/tests/file-board.test.mjs B1/B2 抽出；
// REQ-20260906-007）。UMD 双通道模块：Node 下经 createRequire 取 module.exports。
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCases } from './utils.mjs';

const webRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web');
const B = createRequire(import.meta.url)(path.join(webRoot, 'banner.js'));

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

t('B1 层栈状态机：openLayer 追加/截断，truncateTo 回跳，均纯函数不改动原栈', () => {
  const root = B.openLayer([], '');
  assert.deepEqual(root, [''], '空栈进入根目录应得到仅含根层的栈');
  let layers = B.openLayer(root, 'docs');
  assert.deepEqual(layers, ['', 'docs'], '进入子目录应追加一层');
  layers = B.openLayer(layers, 'docs/agent-team-board');
  assert.deepEqual(layers, ['', 'docs', 'docs/agent-team-board'], '继续下钻继续追加');
  const snapshot = layers.slice();
  const truncated = B.openLayer(layers, 'docs');
  assert.deepEqual(truncated, ['', 'docs'], '重复打开已在栈中的目录应截断到该层（含）');
  assert.deepEqual(layers, snapshot, 'openLayer 不得改动原栈（纯函数）');
  assert.deepEqual(B.truncateTo(layers, 'docs'), ['', 'docs'], '面包屑回跳应截断到该层（含）');
  assert.deepEqual(B.truncateTo(layers, ''), [''], '回跳根应只剩根层');
  assert.deepEqual(B.truncateTo(layers, 'not/in/stack'), layers, '回跳未知路径应原样返回');
  assert.deepEqual(B.openLayer(layers, ''), [''], '进入根目录等同于截断到根层');
});

t('B2 面包屑派生：crumbOf 逐段产出，首段为根；DEFAULT_PATH 保持 agent-team-board/data', () => {
  assert.equal(B.DEFAULT_PATH, 'agent-team-board/data', '默认展开路径应与旧树行为一致');
  const layers = ['', 'agent-team-board', 'agent-team-board/data'];
  const crumb = B.crumbOf(layers, '项目');
  assert.deepEqual(
    crumb,
    [
      { name: '项目', path: '' },
      { name: 'agent-team-board', path: 'agent-team-board' },
      { name: 'data', path: 'agent-team-board/data' },
    ],
    '面包屑应逐段派生，段名取路径末段，根段用注入的项目名',
  );
});


// 适配 web-actions 聚合契约：runCases 吃异步函数数组，[name, fn] 元组在此解包并保留用例名
await runCases(cases.map(([name, fn]) => { const wrapped = async () => { await fn(); console.log(`✓ ${name}`); }; Object.defineProperty(wrapped, 'name', { value: name }); return wrapped; }));
