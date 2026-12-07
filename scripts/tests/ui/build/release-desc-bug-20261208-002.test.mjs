// BUG-20261208-002 预期行为 EXPECT-01 / EXPECT-02：版本发布页签「尚未发布」流程说明删除
// 「不构建产品源码、不构建官网仓库」，并同步英文词典（两语言其余内容保持原样）。
// 浏览器黑盒用例：真实发布页 + 生产前后端，经 lite 链驱动；发布夹具与
// publish-npm-req-20261127-003.test.mjs 同口径（已合并版本 + 九份已审核文档 + main/dev 同指向
// 发布提交），不点「发布」——不需要 npm 命令替身，测试远端仅作发布链路环境夹具保留。
// 断言约定：页面就绪与语言切换等待用 expect（自动重试；装配问题表现为等待超时），本单新行为的
// 判定用 node:assert（红灯必须是断言失败）。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };
// 描述段删除后必须保留的原句关键片段（中英文）：检查说明 / 步骤顺序 / 逐步执行 / 发布时间口径
const f_ZH_KEPT = ['先按检查规则检查', '依次执行 main 全量测试', '推送 main 与 dev 到 origin', '前一步成功才做下一步', '发布时间取置为已发布那一步的时点'];
const f_EN_KEPT = ['checks run first', 'the actions run in order', 'Each step starts only after the previous one succeeds', 'The release time is taken when the plan is marked'];

// 私有：装配「已合并版本 + 九份已审核文档 + main/dev 同指向发布提交」，进入该版本的发布页签
//（未发布空闲态：页签显示「尚未发布。点击「发布」…」流程说明段）。项目不带 npm 发布配置。
async function f_openReleaseTab(t) {
  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'release-demo', version: '1.2.3' }));
  }, async setup(env) {
    t.after(i_installPublishRemote(i_createPublishRemote()));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_names]).status, 0, '发布文档应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '发布文档应实际提交');
    const hash = env.git.i_log()[0].hash;
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '发布夹具应在 dev 分支');
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  // 就绪信号：流程说明段渲染完成——该段在修复前后都含「前一步成功才做下一步」，不含发布结果态内容
  await expect(f.page.locator('[data-rel-ver] p.muted.small'), '发布页签应显示未发布流程说明段').toContainText('前一步成功才做下一步');
  return f;
}

// 私有：等流程说明段文本稳定后读取（语言切换的就地翻译经 MutationObserver 定时器异步完成，
// 主轮询重绘也会短暂带回中文原文；连续多帧一致才取值，到时返回最后一次读数交给用例断言判红灯）。
function f_settledDescText(page) {
  return page.evaluate(() => new Promise((resolve) => {
    const read = () => (document.querySelector('[data-rel-ver] p.muted.small')?.textContent || '').replace(/\s+/g, ' ').trim();
    let last = null;
    let same = 0;
    const deadline = Date.now() + 3000;
    const step = () => {
      const now = read();
      same = now === last ? same + 1 : 0;
      last = now;
      if (same >= 3 || Date.now() > deadline) return resolve(now);
      requestAnimationFrame(() => requestAnimationFrame(step));
    };
    step();
  }));
}

/**
 * 场景：中文界面下打开已合并、尚未发布版本的发布页签，流程说明段不再出现「不构建产品源码、
 * 不构建官网仓库」，其余说明内容保持原样（真实页面入口）。
 * 输入：【文件】九份发布文档与无 npm 配置的 package.json 落盘；【Git】九份文档提交进 main、
 * dev 指向同一提交、当前在 dev，版本计划为已合并未发布；【界面】发布模块选中该版本，切到
 * 「发布」步骤页签，读取说明段文本。
 * 预期：说明段不含「不构建产品源码」「不构建官网仓库」；检查说明、步骤顺序、逐步执行与发布
 * 时间口径的原句片段保留。
 * 单号：BUG-20261208-002（预期行为 EXPECT-01）
 */
test('SC-01 中文发布说明删除不构建字样且其余保留', async function testReleaseDescriptionDropsNoBuildPhrase(t) {
  const f = await f_openReleaseTab(t);
  const text = await f.page.locator('[data-rel-ver] p.muted.small').textContent();
  // 预期 1：被删除的短语不再出现在流程说明里
  assert.doesNotMatch(text, /不构建产品源码/, '发布说明不应再出现「不构建产品源码」');
  assert.doesNotMatch(text, /不构建官网仓库/, '发布说明不应再出现「不构建官网仓库」');
  // 预期 2：其余说明内容保持原样——只删短语，不改动其他文字
  for (const kept of f_ZH_KEPT) assert.ok(text.includes(kept), `发布说明应保留原句片段「${kept}」`);
});

/**
 * 场景：同一发布页签切到英文界面，流程说明段以英文显示且同步删除「不构建产品源码、不构建官网
 * 仓库」的英文对应句，其余英文内容保持（词典随中文文案同步更新，两语言一致，不得整段残留中文）。
 * 输入：SC-01 同一夹具；【界面】点顶栏语言按钮切到英文，等说明段文本稳定后读取。
 * 预期：英文说明段不再出现 product sources are not built / the website is not built，也不残留
 * 中文原句；检查说明、步骤顺序、逐步执行与发布时间口径的英文句子保留。
 * 单号：BUG-20261208-002（预期行为 EXPECT-02）
 */
test('SC-02 英文发布说明同步删除不构建句且其余保留', async function testEnglishDescriptionSyncedWithRemoval(t) {
  const f = await f_openReleaseTab(t);
  // 输入：点顶栏语言按钮切到英文（html lang 属性变化即切换完成的可观察信号；整页就地翻译随即完成）
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切换后界面语言应为英文').toHaveAttribute('lang', 'en');
  const text = await f_settledDescText(f.page);
  // 预期 1：被删除短语的英文对应句不再出现
  assert.doesNotMatch(text, /product sources are not built/, '英文发布说明不应再出现 product sources are not built');
  assert.doesNotMatch(text, /the website is not built/, '英文发布说明不应再出现 the website is not built');
  // 预期 2：词典与中文原句同步——键失同步时英文界面会整段显示中文，不得残留
  assert.doesNotMatch(text, /不构建/, '英文发布说明不应残留中文原句');
  // 预期 3：其余英文内容保持原样——只删对应短语，不改动其他英文文字
  for (const kept of f_EN_KEPT) assert.ok(text.includes(kept), `英文发布说明应保留原句片段「${kept}」`);
});
