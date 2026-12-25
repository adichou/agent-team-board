// REQ-20261216-017 清单对比「复制分析提示词」页面契约：真实页面与生产前后端的黑盒用例，
// 经 lite 链装配（spawn atb serve + 共享浏览器）。覆盖：清单对比页签出现「复制分析提示词」
// 按钮、点击后提示词写入剪贴板并出现成功反馈（SPEC-01 / SPEC-03）、三类全空时禁用（SPEC-01）、
// 剪贴板写入失败时失败反馈不出成功提示且可重试（SPEC-04）、已发布版本随只读锁禁用（SPEC-05）。
// 2026-12-16 交回分析修订（用例自身缺陷，实现不动）：剪贴板断言由 toContain([数组]) 改为字符串
// 子串口径（Playwright toContain 收到字符串时只接受字符串）；已发布播种由 release.published 改为
// release.confirmedAt（/state 的已发布态按 i_isReleased 的 confirmedAt 口径推导）。
// 2026-12-17 分析修订（夹具过期，实现不动）：REQ-20261216-018 SPEC-09 删除写死路径表后
// commands/ 不再默认归类为公开接口变更，夹具改为 package.json 声明 bin / exports 参与
// 识别（改 bin/cli、新增 dist/index.js），剪贴板关键事实断言同步换成 bin/cli。
// 2026-12-19 分析修订（随 BUG-20261218-021 锚点口径，断言不动）：SC-04 的已发布版本夹具补
// 发布锚点——播种发布运行账本（冻结发布前 main 提交）与版本标签 v2.0.3，版本记录带
// confirmedRunId。已发布版本的清单对比改按发布锚点还原（不再实时比较分支当前指向），
// 无锚点时页面提示无法还原而不是列出实时差异；补锚点后本用例在前后两种实现下都成立。
// 2026-12-19 开发修订（同口径，规格断言不动）：实现合入后页签说明文字按锚点显示（已发布版本
// 不再出现「以 main 为基准」），f_openDiffTab 的就绪等待从说明文字改为同随就绪态渲染的
// 结构性就绪信号，四种场景（draft / 已发布带锚点）通用。2026-12-21 分析修订（随
// REQ-20261220-009 SPEC-02 撤掉页签「添加文件」按钮，断言不动）：就绪等待从
// [data-diff-addopen] 改为分组容器（.bld-diff-grp，同样只随就绪态渲染）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_clipboard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_VERSION = { ...i_VERSION, id: 'BLD-20261216-001', version: '2.0.3', name: '示例版本', items: [{ itemId: 'REQ-20261210-001', title: '示例需求条目' }] };
const f_BTN_NAME = '复制分析提示词';
// 已发布版本的发布运行编号与账本（生产形态 BPUB-UUID，路径与 build-store.f_publishRunOf 同源）。
const f_BPUB = 'BPUB-2b1d4e6a-8c3f-4a2b-9d5e-0f1a2b3c4d5e';

// 双分支共有基线（与 release-diff 服务契约夹具同形）。公开接口经 package.json 的
// bin / exports 声明参与识别（REQ-20261216-018 SPEC-03 口径）。
const f_PKG_FIELDS = { name: 'release-demo', bin: { cli: 'bin/cli' }, exports: { '.': './dist/index.js' } };
function f_pkg(fields) {
  return `${JSON.stringify({ ...f_PKG_FIELDS, ...fields }, null, 2)}\n`;
}
function f_seedBaseFiles(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_pkg({ version: '1.0.0' }));
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新日志\n\n## 1.0.0\n\n- 基线\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/bin`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/bin/cli`, '#!/usr/bin/env node\nconsole.log("v1");\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/lib`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/lib/inner.mjs`, 'export const inner = 1;\n');
}

// dev 相对 main 的发布相关变更（配置 / 接口 / 文档各一枚以上）。
async function f_setupShippedChanges(env) {
  const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
  w('package.json', f_pkg({ version: '2.0.3' }));
  w('bin/cli', '#!/usr/bin/env node\nconsole.log("v2");\n');
  w('dist/index.js', 'export default 2;\n');
  w('README.md', '# demo\n\n新版说明\n');
  assert.equal(env.git.i_run(['add', '--', 'package.json', 'README.md', 'bin', 'dist']).status, 0, '夹具变更应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-017']).status, 0, '夹具应实际提交到 dev');
}

// dev 相对 main 只有内部实现改动（三类全空）。
async function f_setupInternalOnlyChange(env) {
  env.fs.writeTextFile(`${i_PROJECT_ROOT}/scripts/lib/inner.mjs`, 'export const inner = 2;\n');
  assert.equal(env.git.i_run(['add', '--', 'scripts']).status, 0, '夹具变更应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'chore: 内部实现调整 REQ-20261216-017']).status, 0, '夹具应实际提交到 dev');
}

// 已发布版本的发布落点夹具（BUG-20261218-021 锚点口径）：先记发布前 main 提交，再按既有
// shipped changes 提交到 dev，打版本标签 v2.0.3 并播种发布运行账本（succeeded + 冻结的发布
// 输入）；不快进 main——夹具只验证页面只读锁与对比内容，发布锚点可解析即可。
async function f_setupAnchoredRelease(env) {
  const mainSha = env.git.i_run(['rev-parse', 'refs/heads/main']).stdout.trim();
  const devSha = env.git.i_run(['rev-parse', 'refs/heads/dev']).stdout.trim();
  await f_setupShippedChanges(env);
  const releasedSha = env.git.i_run(['rev-parse', 'refs/heads/dev']).stdout.trim();
  assert.equal(env.git.i_run(['tag', `v${f_VERSION.version}`, releasedSha]).status, 0, '夹具应打版本标签 v2.0.3');
  env.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${f_BPUB}/run.json`, JSON.stringify({
    id: f_BPUB, bldId: f_VERSION.id, productId: 'project', bldName: f_VERSION.name, version: f_VERSION.version,
    status: 'succeeded', createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z', logs: [],
    frozen: { mainBranch: 'main', mainSha, devSha, version: f_VERSION.version, items: [] },
    steps: [{ key: 'released', status: 'done', label: '版本计划置为已发布' }],
  }));
}

// 打开发布模块并切到清单对比页签，等对比数据就绪（页签说明文字随就绪态渲染）后返回；
// 先等就绪再断言按钮，绿灯阶段不与加载态竞态，红灯阶段按钮 count 断言仍立即失败。versionPatch 用于改种子版本记录（如已发布态）。
async function f_openDiffTab(t, { setup, versionPatch } = {}) {
  const f = await i_openBuild(t, {
    versions: [{ ...f_VERSION, ...(versionPatch || {}) }],
    ...i_boardData({ seed: f_seedBaseFiles, setup: setup || f_setupShippedChanges }),
  });
  await f.page.locator('#buildView .rel-detail').waitFor(); // 详情区就绪（等 loading 态结束，避免竞态）
  await f.page.locator('[data-step="diff"]').click();
  // 等对比数据就绪：分组容器只随就绪态（phase=idle）渲染，是结构性的就绪信号。
  // BUG-20261218-021 起说明文字按锚点口径变化，不再依赖说明文字的具体文案；
  // REQ-20261220-009 起页签不再渲染「添加文件」按钮，就绪等待改用分组容器。
  await f.page.locator('.bld-diff-grp').first().waitFor({ timeout: 15_000 });
  return { ...f, btn: f.page.getByRole('button', { name: f_BTN_NAME, exact: true }) };
}

// 读整个构建视图文本（按钮与状态反馈文案都在其中）。
async function f_viewText(f) {
  return f.page.locator('#buildView').innerText();
}

/** 场景：清单对比页签出现「复制分析提示词」按钮，点击后提示词写入剪贴板并出现成功反馈（SPEC-01 / SPEC-02 / SPEC-03）。
 * 输入：【数据】dev 相对 main 有配置 / 文档等分组变更，版本计划关联条目 REQ-20261210-001；
 * 【操作】打开清单对比页签，点击「复制分析提示词」。
 * 预期：按钮存在且可点；点击后剪贴板内容含项目根、变更文件路径与关联条目编号。
 * 预期 2：按钮旁出现成功反馈「✓ 已复制分析提示词」。
 * 实现前红灯：按钮尚不存在。
 * 单号：REQ-20261216-017（2026-12-25 分析修订：REQ-20261221-004 起公开接口组不再按清单入口
 * 自动归类，提示词关键事实断言改用配置 / 文档路径）
 */
test('SC-01 点击复制分析提示词入剪贴板并出现成功反馈', async function testDiffPromptCopiesPromptWithSuccessFeedback(t) {
  const f = await f_openDiffTab(t);
  // 预期 0（基线）：按钮存在且可点
  assert.equal(await f.btn.count(), 1, '清单对比页签应有「复制分析提示词」按钮');
  await expect(f.btn, '数据就绪后按钮应可点').toBeEnabled();
  // 输入：点击复制
  await f.btn.click();
  // 预期 1：剪贴板内容为生成的提示词（含关键事实）——先等写入完成（toContain 收到字符串时
  // 只接受字符串子串，不能传数组），再取剪贴板全文逐项核对关键事实
  await expect.poll(async () => i_clipboard(f), { message: '点击后应把提示词写入剪贴板' }).toContain(i_PROJECT_ROOT);
  const copied = await i_clipboard(f);
  for (const fact of [f_VERSION.id, 'package.json', 'README.md', f_VERSION.items[0].itemId]) {
    assert.ok(copied.includes(fact), `提示词应含关键事实「${fact}」，实得前 200 字：${copied.slice(0, 200)}`);
  }
  // 预期 2：按钮旁出现成功反馈
  await expect.poll(async () => (await f_viewText(f)).includes('✓ 已复制分析提示词'), { message: '应出现成功反馈' }).toBe(true);
});

/** 场景：三类全空时按钮禁用且不产生生成请求（SPEC-01 可用条件）。
 * 输入：【数据】dev 相对 main 只有内部实现改动（清单对比三类全空）；【操作】打开清单对比页签读按钮状态。
 * 预期：按钮禁用、悬停说明为「无变更，无需分析」，页签显示三类「无变更」。
 * 实现前红灯：按钮尚不存在。
 * 单号：REQ-20261216-017
 */
test('SC-02 三类全空时按钮禁用并说明原因', async function testDiffPromptDisabledWhenNoChanges(t) {
  const f = await f_openDiffTab(t, { setup: f_setupInternalOnlyChange });
  // 等对比数据就绪（三类「无变更」出现），避免与加载态竞态
  await expect.poll(async () => (await f_viewText(f)).includes('无变更'), { message: '清单对比应显示三类无变更' }).toBe(true);
  // 预期：按钮禁用并说明原因
  assert.equal(await f.btn.count(), 1, '空对比下按钮仍应存在（禁用态，说明原因）');
  await expect(f.btn, '三类全空时按钮应禁用').toBeDisabled();
  const title = await f.btn.getAttribute('title');
  assert.ok(String(title || '').includes('无变更'), `禁用态悬停说明应写明无变更，实得：${title}`);
});

/** 场景：剪贴板写入失败时失败反馈不出成功提示，剪贴板保持原内容，可重试（SPEC-04）。
 * 输入：【界面】预置剪贴板原文并注入门面写入失败；【操作】点击复制，随后解除失败再点重试。
 * 预期：失败后按钮旁出现「✕ 复制失败」，不出现成功反馈，剪贴板仍为原文。
 * 预期 2：恢复后重试成功：剪贴板变为提示词，出现成功反馈。
 * 实现前红灯：按钮尚不存在。
 * 单号：REQ-20261216-017
 */
test('SC-03 复制失败不出成功提示并可重试', async function testDiffPromptCopyFailureShowsErrorAndRetry(t) {
  const f = await f_openDiffTab(t);
  assert.equal(await f.btn.count(), 1, '清单对比页签应有「复制分析提示词」按钮');
  // 输入：预置剪贴板原文并注入写入失败（经剪贴板门面 t_mock）
  await liteBrowser.t_clipboard.t_mock({ text: '复制前的内容', writeError: new Error('剪贴板权限被拒绝') });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  assert.equal(await i_clipboard(f), '复制前的内容', '操作前剪贴板应有原内容');
  await f.btn.click();
  // 预期 1：失败反馈、无成功提示、原剪贴板内容未被覆盖
  await expect.poll(async () => (await f_viewText(f)).includes('✕ 复制失败'), { message: '应出现失败反馈' }).toBe(true);
  assert.equal(await i_clipboard(f), '复制前的内容', '复制失败不能覆盖原剪贴板内容');
  assert.ok(!(await f_viewText(f)).includes('✓ 已复制分析提示词'), '失败时不得出现成功反馈');
  await expect(f.btn, '失败后按钮应恢复可点以便重试').toBeEnabled();
  // 输入：解除失败注入后重试
  await liteBrowser.t_clipboard.t_unmock();
  await f.btn.click();
  // 预期 2：重试成功——剪贴板变为提示词并出现成功反馈（toContain 改字符串子串口径，
  // 版本计划编号在写入完成后取全文单独核对）
  await expect.poll(async () => i_clipboard(f), { message: '重试应把提示词写入剪贴板' }).toContain(i_PROJECT_ROOT);
  assert.ok((await i_clipboard(f)).includes(f_VERSION.id), '重试写入的提示词应含版本计划编号');
  await expect.poll(async () => (await f_viewText(f)).includes('✓ 已复制分析提示词'), { message: '重试成功应出现成功反馈' }).toBe(true);
});

/** 场景：已发布版本上按钮随只读锁禁用（SPEC-05）。
 * 输入：【数据】已发布版本（release.confirmedAt 在账——/state 的已发布态按 i_isReleased 的
 * confirmedAt 口径推导，种子里另有标记到不了页面）与三类变更，夹具补发布锚点（发布运行账本
 * 冻结发布前 main 提交 + 版本标签 v2.0.3，BUG-20261218-021 口径修订）；【操作】打开清单对比
 * 页签读按钮状态。
 * 预期：按钮禁用、悬停说明沿用只读锁文案「已发布，版本计划仅可查看」。
 * 实现前红灯：按钮尚不存在。
 * 单号：REQ-20261216-017
 */
test('SC-04 已发布版本按钮随只读锁禁用', async function testDiffPromptLockedWhenPublished(t) {
  const f = await f_openDiffTab(t, {
    versionPatch: { release: { confirmedAt: '2026-12-12T02:00:00.000Z', confirmedRunId: f_BPUB } },
    setup: f_setupAnchoredRelease,
  });
  await expect.poll(async () => (await f_viewText(f)).includes('package.json'), { message: '清单对比数据应就绪' }).toBe(true);
  assert.equal(await f.btn.count(), 1, '已发布版本的清单对比页签仍应有该按钮（禁用态）');
  await expect(f.btn, '已发布版本上按钮应禁用').toBeDisabled();
  const title = await f.btn.getAttribute('title');
  assert.ok(String(title || '').includes('已发布'), `已发布版本悬停说明应为只读锁文案，实得：${title}`);
});
