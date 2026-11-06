// i18n 词典完整性（REQ-20260911-005 D1/D2）：值无中文、无重复键、动态键可编译、
// 捕获组引用不越界；EN 键含中文且值非空；运行时 t() 与 _dict.EN 口径合一。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../web/i18n.js';

const I = globalThis.ATBI18N;
assert.ok(I, 'i18n.js 应在 globalThis.ATBI18N 暴露接口');
const { EN, EN_DYNAMIC, ALLOWLIST } = I._dict;

/** 场景：D1a EN 键含中文、值非空且不含中文。单号 REQ-20260911-005。 */
test('D1a EN：键含中文、值非空且不含中文', () => {
  // 输入：遍历生产词典 EN 全部键值（静态导入 web/i18n.js）
  const bad = [];
  for (const [k, v] of Object.entries(EN)) {
    if (!/[\u4e00-\u9fff]/.test(k)) bad.push(`键无中文：${k}`);
    if (!v || !String(v).trim()) bad.push(`值为空：${k}`);
    if (/[\u4e00-\u9fff]/.test(v)) bad.push(`值含中文：${k} → ${v}`);
  }
  assert.deepEqual(bad, [], `词典质量问题：\n${bad.slice(0, 20).join('\n')}`);
});

/** 场景：D1b EN_DYNAMIC 键含 ◇ 与中文、值不含中文、捕获组引用不越界。单号 REQ-20260911-005。 */
test('D1b EN_DYNAMIC：键含 ◇ 与中文、捕获组不越界', () => {
  // 输入：遍历 EN_DYNAMIC 全部键并编译捕获组正则
  const bad = [];
  for (const [k, v] of Object.entries(EN_DYNAMIC)) {
    const marks = (k.match(/◇/g) || []).length;
    if (marks < 1) bad.push(`动态键缺 ◇：${k}`);
    if (!/[\u4e00-\u9fff]/.test(k)) bad.push(`动态键无中文：${k}`);
    if (/[\u4e00-\u9fff]/.test(v)) bad.push(`动态值含中文：${k} → ${v}`);
    const refs = [...String(v).matchAll(/\$(\d+)/g)].map((m) => Number(m[1]));
    if (refs.some((r) => r < 1 || r > marks)) bad.push(`捕获组越界（◇=${marks}）：${k} → ${v}`);
  }
  assert.deepEqual(bad, [], `动态词典质量问题：\n${bad.slice(0, 20).join('\n')}`);
});

/** 场景：D1c 键唯一性——EN 与 EN_DYNAMIC 无交叠。单号 REQ-20260911-005。 */
test('D1c 键唯一性：EN 与 EN_DYNAMIC 无交叠', () => {
  // 输入：取 EN 与 EN_DYNAMIC 键集合求交
  const overlap = Object.keys(EN).filter((k) => k in EN_DYNAMIC);
  assert.deepEqual(overlap, [], `同键两处定义：${overlap.slice(0, 10)}`);
});

/** 场景：D1d ALLOWLIST 每条都注明豁免原因。单号 REQ-20260911-005。 */
test('D1d ALLOWLIST 每条注明豁免原因', () => {
  // 输入：遍历 ALLOWLIST 全部条目检查原因字段
  const bad = Object.entries(ALLOWLIST).filter(([, reason]) => !reason || !String(reason).trim());
  assert.deepEqual(bad.map(([k]) => k), [], 'ALLOWLIST 必须逐条注明豁免原因');
});

/** 场景：D1e EN 值唯一——反向映射无歧义。单号 REQ-20260911-005。 */
test('D1e EN 值唯一', () => {
  // 输入：反转 EN 值集合检查重复
  const seen = new Map();
  const dup = [];
  for (const [k, v] of Object.entries(EN)) {
    if (seen.has(v)) dup.push(`${v} ← ${seen.get(v)} | ${k}`);
    else seen.set(v, k);
  }
  assert.deepEqual(dup, [], `英文值重复会让切回中文时无法还原：\n${dup.join('\n')}`);
});

/** 场景：D1f 运行时查表合一——_dict.EN 每键经 t() 可查、en 译值可回 zh。单号 REQ-20260911-005、BUG-20260925-003。 */
test('D1f 运行时查表合一（BUG-20260925-003）', () => {
  // 输入：对 _dict.EN 每键调用 t() 查询并以 en 译值回查 zh
  const before = I.getLang();
  const notTranslated = [];
  const notReversible = [];
  I.setLang('en');
  for (const [k, v] of Object.entries(EN)) {
    if (I.t(k) !== v) notTranslated.push(`${k} → ${I.t(k)}（期望 ${v}）`);
  }
  I.setLang('zh');
  for (const [k, v] of Object.entries(EN)) {
    if (I.t(v) !== k) notReversible.push(`${v} → ${I.t(v)}（期望 ${k}）`);
  }
  I.setLang(before);
  assert.deepEqual(notTranslated, [], `键在 _dict.EN 而 t() 查不到：\n${notTranslated.slice(0, 15).map((s) => '  - ' + s).join('\n')}`);
  assert.deepEqual(notReversible, [], `en 译值切回 zh 无法还原：\n${notReversible.slice(0, 15).map((s) => '  - ' + s).join('\n')}`);
});
