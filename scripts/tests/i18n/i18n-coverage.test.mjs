// i18n 覆盖卡点（REQ-20260911-005 C1/C2）：扫描 app.js + diff-view.js + index.html + case-ref.js 全部
// 中文片段，每条须命中 EN / EN_DYNAMIC / ALLOWLIST；ALLOWLIST 不得与词典冗余。
// 新增中文文案不同步词典（或豁免）时本测试变红。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { makeScanner, scanHtml, extractFragments } from './js-string-scanner.mjs';
import '../../web/i18n.js';

const webRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web');
const I = globalThis.ATBI18N;
assert.ok(I, 'i18n.js 应在 globalThis.ATBI18N 暴露接口');
const { EN, EN_DYNAMIC, ALLOWLIST } = I._dict;
const appJs = readFileSync(path.join(webRoot, 'app.js'), 'utf8');
const diffViewJs = readFileSync(path.join(webRoot, 'diff-view.js'), 'utf8');
const caseRefJs = readFileSync(path.join(webRoot, 'case-ref.js'), 'utf8');
const indexHtml = readFileSync(path.join(webRoot, 'index.html'), 'utf8');
const records = [
  ...makeScanner().run(appJs).map((r) => ({ ...r, file: 'app.js' })),
  ...makeScanner().run(diffViewJs).map((r) => ({ ...r, file: 'diff-view.js' })),
  ...makeScanner().run(caseRefJs).map((r) => ({ ...r, file: 'case-ref.js' })), // REQ-20261107-001
  ...scanHtml(indexHtml).map((r) => ({ ...r, file: 'index.html' })),
];
const { texts, attrs } = extractFragments(records);
const all = [...new Set([...texts, ...attrs])].sort();

/** 场景：C1 app.js + diff-view.js + index.html 全部中文片段均被词典或豁免覆盖。单号 REQ-20260911-005。 */
test(`C1 全部中文片段（文本+属性，共 ${all.length} 条）均被词典或豁免覆盖`, () => {
  // 输入：静态扫描 app.js + diff-view.js + index.html 全部中文片段，与词典/豁免表比对
  const missing = all.filter((s) => !(s in EN || s in EN_DYNAMIC || s in ALLOWLIST));
  assert.deepEqual(missing, [], `缺少词典/豁免条目（新增文案须同步 i18n.js 或 ALLOWLIST 注明）：\n${missing.map((s) => '  - ' + s).join('\n')}`);
});

/** C1b 含 ◇ 的片段必须走 EN_DYNAMIC，不能挂静态词典。 */
/** 场景：C1b 含 ◇ 的动态片段必须走 EN_DYNAMIC，不得进入静态词典。单号 REQ-20260911-005。 */
test('C1b 含 ◇ 的片段必须走 EN_DYNAMIC', () => {
  // 输入：过滤含 ◇ 的片段与静态词典 EN 求交
  const bad = all.filter((s) => s.includes('◇') && s in EN);
  assert.deepEqual(bad, [], `动态片段误入静态词典：${bad.slice(0, 10)}`);
});

/** 场景：C2 ALLOWLIST 无冗余——已入词典的条目不得再豁免。单号 REQ-20260911-005。 */
test('C2 ALLOWLIST 无冗余', () => {
  // 输入：以词典键过滤 ALLOWLIST 求冗余条目
  const redundant = Object.keys(ALLOWLIST).filter((k) => k in EN || k in EN_DYNAMIC);
  assert.deepEqual(redundant, [], `豁免条目已存在词典：${redundant.slice(0, 10)}`);
});
