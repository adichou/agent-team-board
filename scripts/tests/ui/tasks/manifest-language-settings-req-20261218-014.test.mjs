// REQ-20261218-014 支持在 package.json 显式声明 ATB 项目语言：SPEC-07 设置页技术栈识别与来源提示，
// 7 个关联用例。实现未落地时全部为有效断言红灯（ERR_ASSERTION）。
// 覆盖面：设置读取接口的 stacks 认显式声明（SC-09 声明 js 不再带 typescript、SC-10 声明 ts 即使无
// typescript 依赖也带 typescript）；设置页「测试运行器」分区按声明显隐 TypeScript 测试命令并写对
//「已识别技术栈」提示（SC-11 声明 js、SC-12 声明 ts）；提示行写明来源「来自 package.json 显式声明」
//（SC-17 声明 js、SC-18 声明 ts）与来源文案的中英文案（SC-19 词典两语言同步）。非法声明回落自动检测、
// 无声明不写来源属护栏，不登记（见条目 test-cases.md SC-00）。
// 业务真实执行：真实页面 + 生产前后端（i_openBoard / i_openSettings 经 atb serve 入口与 lite-browser）；
// 项目文件落 lite 内存卷。
// 说明：本文件扩展名为 .test.ts（项目当前被识别为 TypeScript，分析回执拒绝新登记的 .mjs 用例），
// 内容按 tech/node.md 既有 node:test 形态书写，仅使用 JavaScript 语法。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';
import { i_pageI18n } from '../../lib/i18n-page-script.mjs';

// 来源提示：显式声明的项目在「已识别技术栈」后追加的固定片段（SPEC-07）
const f_SOURCE = '来自 package.json 显式声明';

const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;
// Node 项目清单：声明 tsTestCommand 等配置项所需的最小形状；typescript 依赖由各用例按需增删。
const f_NO_TS_DEPS = { name: 'stack-app', dependencies: {} };

/**
 * 场景：SC-09 清单显式声明 js 且保留 typescript 依赖时，设置读取接口的技术栈识别不再带 typescript。
 * 输入：【文件】/mock/project/package.json 声明 typescript 依赖、atb.language 为 "js"；【请求】GET /api/tasks/settings。
 * 预期：读取成功（状态 200）。
 * 预期 2（红灯断言）：响应 stacks 为 ['node']（现状仍按 typescript 依赖识别出 typescript）。
 * 单号：REQ-20261218-014（SPEC-07）。
 */
test('SC-09 显式 js 时设置读取不再识别 typescript', async function testExplicitJsSettingsStacksOmitTypeScript(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      fs.writeFileSync('/mock/project/package.json', JSON.stringify({
        ...f_NO_TS_DEPS,
        devDependencies: { typescript: '^5.0.0' },
        atb: { language: 'js' },
      }));
    },
  });
  // 输入：读取任务设置
  const r = await f.environment.http.request('GET', `/api/tasks/settings${f_PROJECT_Q}`);
  // 预期 1：读取应成功
  assert.equal(r.status, 200, `读取应成功：${JSON.stringify(r.json).slice(0, 200)}`);
  // 预期 2：显式 js 时不应识别出 typescript
  assert.deepEqual(r.json.stacks, ['node'], `显式声明 js 时 stacks 应只有 node：${JSON.stringify(r.json.stacks)}`);
});

/**
 * 场景：SC-10 清单显式声明 ts 且没有 typescript 依赖时，设置读取接口仍识别出 typescript。
 * 输入：【文件】/mock/project/package.json 无 typescript 依赖、atb.language 为 "ts"；【请求】GET /api/tasks/settings。
 * 预期：读取成功（状态 200）。
 * 预期 2（红灯断言）：响应 stacks 为 ['node', 'typescript']（现状因无 typescript 依赖只返回 node）。
 * 单号：REQ-20261218-014（SPEC-07）。
 */
test('SC-10 显式 ts 时设置读取识别 typescript', async function testExplicitTsSettingsStacksIncludeTypeScript(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      fs.writeFileSync('/mock/project/package.json', JSON.stringify({ ...f_NO_TS_DEPS, atb: { language: 'ts' } }));
    },
  });
  // 输入：读取任务设置
  const r = await f.environment.http.request('GET', `/api/tasks/settings${f_PROJECT_Q}`);
  // 预期 1：读取应成功
  assert.equal(r.status, 200, `读取应成功：${JSON.stringify(r.json).slice(0, 200)}`);
  // 预期 2：显式 ts 时应识别出 node 与 typescript
  assert.deepEqual(r.json.stacks, ['node', 'typescript'], `显式声明 ts 时 stacks 应为 node 与 typescript：${JSON.stringify(r.json.stacks)}`);
});

/**
 * 场景：SC-11 显式声明 js 的项目打开设置页「任务流程」，「测试运行器」分区不再显示 TypeScript 测试命令，
 * 技术栈提示只写 Node。
 * 输入：【文件】/mock/project/package.json 声明 typescript 依赖、atb.language 为 "js"；【操作】打开设置页任务流程面板。
 * 预期：分区可见。
 * 预期 2（红灯断言）：TypeScript 测试命令输入框不渲染。
 * 预期 3（红灯断言）：#trtStackHint 含「已识别技术栈」与 Node，且不含 TypeScript。
 * 单号：REQ-20261218-014（SPEC-07）。
 */
test('SC-11 显式 js 时设置页不显示 TypeScript 测试命令', async function testExplicitJsSettingsPageHidesTsCommand(t) {
  const f = await i_openSettings(t, {
    panel: '任务流程',
    seed(fs) {
      fs.writeFileSync('/mock/project/package.json', JSON.stringify({
        ...f_NO_TS_DEPS,
        devDependencies: { typescript: '^5.0.0' },
        atb: { language: 'js' },
      }));
    },
  });
  const section = f.page.locator('section.test-runner-settings');
  // 预期 1：分区可见
  await section.waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 2：显式 js 时不应渲染 TypeScript 测试命令
  assert.equal(await section.locator('#trtTsTestCommand').count(), 0, '显式声明 js 时不应显示 TypeScript 测试命令');
  // 预期 3：技术栈提示应写 Node 且不含 TypeScript
  const hint = await section.locator('#trtStackHint').textContent();
  assert.match(String(hint), /已识别技术栈/, `提示应写明已识别技术栈：${hint}`);
  assert.match(String(hint), /Node/, `提示应点名 Node：${hint}`);
  assert.doesNotMatch(String(hint), /TypeScript/, `显式声明 js 时提示不应含 TypeScript：${hint}`);
});

/**
 * 场景：SC-12 显式声明 ts 且没有 typescript 依赖的项目打开设置页「任务流程」，「测试运行器」分区显示
 * TypeScript 测试命令，技术栈提示写 TypeScript。
 * 输入：【文件】/mock/project/package.json 无 typescript 依赖、atb.language 为 "ts"；【操作】打开设置页任务流程面板。
 * 预期：分区可见。
 * 预期 2（红灯断言）：TypeScript 测试命令输入框可见（现状因未识别 typescript 而不渲染）。
 * 预期 3（红灯断言）：#trtStackHint 含「已识别技术栈」与 TypeScript。
 * 单号：REQ-20261218-014（SPEC-07）。
 */
test('SC-12 显式 ts 时设置页显示 TypeScript 测试命令', async function testExplicitTsSettingsPageShowsTsCommand(t) {
  const f = await i_openSettings(t, {
    panel: '任务流程',
    seed(fs) {
      fs.writeFileSync('/mock/project/package.json', JSON.stringify({ ...f_NO_TS_DEPS, atb: { language: 'ts' } }));
    },
  });
  const section = f.page.locator('section.test-runner-settings');
  // 预期 1：分区可见
  await section.waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 2：显式 ts 时应渲染 TypeScript 测试命令
  assert.equal(await section.locator('#trtTsTestCommand').isVisible(), true, '显式声明 ts 时应显示 TypeScript 测试命令');
  // 预期 3：技术栈提示应点名 TypeScript
  const hint = await section.locator('#trtStackHint').textContent();
  assert.match(String(hint), /已识别技术栈/, `提示应写明已识别技术栈：${hint}`);
  assert.match(String(hint), /TypeScript/, `提示应点名 TypeScript：${hint}`);
});

/**
 * 场景：SC-17 清单显式声明 js 且保留 typescript 依赖的项目打开设置页「任务流程」，「已识别技术栈」提示行
 * 写明识别结果来自 package.json 显式声明。
 * 输入：【文件】/mock/project/package.json 声明 typescript 依赖、atb.language 为 "js"；【操作】打开设置页任务流程面板。
 * 预期：分区可见。
 * 预期 2（红灯断言）：#trtStackHint 含「已识别技术栈」与「来自 package.json 显式声明」。
 * 预期 3：提示不含 TypeScript（来源提示写对对象——是 js 声明的结果）。
 * 单号：REQ-20261218-014（SPEC-07，人工 u3）。
 */
test('SC-17 显式 js 时设置页提示行写明来自显式声明', async function testExplicitJsSettingsHintNamesDeclarationSource(t) {
  const f = await i_openSettings(t, {
    panel: '任务流程',
    seed(fs) {
      fs.writeFileSync('/mock/project/package.json', JSON.stringify({
        ...f_NO_TS_DEPS,
        devDependencies: { typescript: '^5.0.0' },
        atb: { language: 'js' },
      }));
    },
  });
  const section = f.page.locator('section.test-runner-settings');
  // 预期 1：分区可见
  await section.locator('#trtStackHint').waitFor({ state: 'visible', timeout: 10_000 });
  const hint = String(await section.locator('#trtStackHint').textContent());
  // 预期 2：提示应写明来源
  assert.match(hint, /已识别技术栈/, `提示应写明已识别技术栈：${hint}`);
  assert.ok(hint.includes(f_SOURCE), `显式声明 js 时提示应写明「${f_SOURCE}」：${hint}`);
  // 预期 3：显式 js 的识别结果不含 TypeScript
  assert.doesNotMatch(hint, /TypeScript/, `显式声明 js 时提示不应含 TypeScript：${hint}`);
});

/**
 * 场景：SC-18 清单显式声明 ts 且没有 typescript 依赖的项目打开设置页「任务流程」，「已识别技术栈」提示行
 * 同样写明识别结果来自 package.json 显式声明。
 * 输入：【文件】/mock/project/package.json 无 typescript 依赖、atb.language 为 "ts"；【操作】打开设置页任务流程面板。
 * 预期：分区可见。
 * 预期 2（红灯断言）：#trtStackHint 含 TypeScript 与「来自 package.json 显式声明」。
 * 单号：REQ-20261218-014（SPEC-07，人工 u3）。
 */
test('SC-18 显式 ts 时设置页提示行写明来自显式声明', async function testExplicitTsSettingsHintNamesDeclarationSource(t) {
  const f = await i_openSettings(t, {
    panel: '任务流程',
    seed(fs) {
      fs.writeFileSync('/mock/project/package.json', JSON.stringify({ ...f_NO_TS_DEPS, atb: { language: 'ts' } }));
    },
  });
  const section = f.page.locator('section.test-runner-settings');
  // 预期 1：分区可见
  await section.locator('#trtStackHint').waitFor({ state: 'visible', timeout: 10_000 });
  const hint = String(await section.locator('#trtStackHint').textContent());
  // 预期 2：提示应含 TypeScript 并写明来源
  assert.match(hint, /TypeScript/, `显式声明 ts 时提示应点名 TypeScript：${hint}`);
  assert.ok(hint.includes(f_SOURCE), `显式声明 ts 时提示应写明「${f_SOURCE}」：${hint}`);
});

/**
 * 场景：SC-19 界面词典为来源提示提供中英文案（英文界面下来源提示不能残留中文）。
 * 输入：【界面】打开真实看板设置页（页面加载 scripts/web/i18n.js 词典）；【文件】导入同一运行时词典。
 * 预期：SC-19 来源提示的中英文案在界面词典同步（下列各项逐条成立）。
 * 预期 1（红灯断言）：静态英文词典含来源提示片段的词条。
 * 预期 2：译文非空、与中文不同，且写明 package.json。
 * 单号：REQ-20261218-014（SPEC-07，人工 u3；BUG-20260912-001 中英文同步）。
 */
test('SC-19 来源提示的中英文案在界面词典同步', async function testDeclarationSourceHintHasEnglishEntry(t) {
  // 输入：打开真实看板设置页（词典随页面脚本加载）
  await i_openSettings(t, { panel: '任务流程', seed(fs) {
    fs.writeFileSync('/mock/project/package.json', JSON.stringify({ ...f_NO_TS_DEPS, atb: { language: 'js' } }));
  } });
  const en = i_pageI18n()._dict.EN;
  // 预期 1：词典应有来源提示片段的词条（实现按「（来自 package.json 显式声明）」固定片段登记）
  const key = `（${f_SOURCE}）`;
  assert.ok(Object.hasOwn(en, key), `界面词典应有词条「${key}」：实现未落地，英文界面会残留中文`);
  // 预期 2：译文应为写明 package.json 的英文
  assert.match(String(en[key]), /package\.json/, `来源提示译文应写明 package.json：${en[key]}`);
  assert.notEqual(String(en[key]), key, `来源提示译文不应与中文原文相同：${en[key]}`);
});
